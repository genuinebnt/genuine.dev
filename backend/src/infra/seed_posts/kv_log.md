A database that forgets everything when it restarts is a cache. The cheapest way out is a write-ahead log: before changing anything in memory, append the change to a file. On start, read the file from the top and apply every line. This is a key-value store in about a hundred lines of Go that does exactly that, in nine files across three folders.

It is shown, not run: the point is the shape of the code and how the pieces call each other. Use the steps, the file list, quick open (**⌘P**) and find in project (**⌘⇧F**).

:::codebase "kv-with-a-log"
```go filename="go.mod"
module example.com/kv

go 1.24
```

```go filename="cmd/kv/main.go"
package main

import (
	"bufio"
	"fmt"
	"os"
	"strings"

	"example.com/kv/internal/store"
)

func main() {
	logFile, err := os.OpenFile("kv.log", os.O_RDWR|os.O_CREATE|os.O_APPEND, 0o644)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	defer logFile.Close()

	db, err := store.Open(logFile, logFile)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}

	input := bufio.NewScanner(os.Stdin)
	for input.Scan() {
		fields := strings.Fields(input.Text())
		switch {
		case len(fields) == 3 && fields[0] == "set":
			db.Set(fields[1], fields[2])
		case len(fields) == 2 && fields[0] == "get":
			value, ok := db.Get(fields[1])
			fmt.Println(value, ok)
		case len(fields) == 2 && fields[0] == "del":
			db.Delete(fields[1])
		default:
			fmt.Println("usage: set <key> <value> | get <key> | del <key>")
		}
	}
}
```

```markdown filename="docs/FORMAT.md"
# Log format

One record per line, three fields separated by a tab:

| field | meaning |
|---|---|
| `op` | `set` or `del` |
| `key` | no tabs or newlines |
| `value` | empty for `del` |

Replaying the file from the top, in order, rebuilds the map. Nothing is ever rewritten in place.
```

```go filename="internal/store/store.go"
// Package store is a map that survives a restart by logging every change first.
package store

import (
	"io"
	"sync"

	"example.com/kv/internal/wal"
)

type Store struct {
	mu   sync.RWMutex
	data map[string]string
	log  io.Writer
}

// Open rebuilds the map from the log, then appends new changes to it.
func Open(history io.Reader, log io.Writer) (*Store, error) {
	s := &Store{data: map[string]string{}, log: log}
	err := wal.Replay(history, s.apply)
	return s, err
}

func (s *Store) apply(r wal.Record) {
	switch r.Op {
	case "set":
		s.data[r.Key] = r.Value
	case "del":
		delete(s.data, r.Key)
	}
}

func (s *Store) Get(key string) (string, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	value, ok := s.data[key]
	return value, ok
}

func (s *Store) Set(key, value string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	record := wal.Record{Op: "set", Key: key, Value: value}
	if err := wal.Append(s.log, record); err != nil {
		return err
	}
	s.apply(record)
	return nil
}

func (s *Store) Delete(key string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	record := wal.Record{Op: "del", Key: key}
	if err := wal.Append(s.log, record); err != nil {
		return err
	}
	s.apply(record)
	return nil
}
```

```go filename="internal/store/store_test.go"
package store

import (
	"bytes"
	"strings"
	"testing"
)

func TestReopeningReplaysEveryChange(t *testing.T) {
	var log bytes.Buffer
	first, _ := Open(strings.NewReader(""), &log)
	first.Set("a", "1")
	first.Set("b", "2")
	first.Delete("a")

	second, err := Open(&log, &bytes.Buffer{})
	if err != nil {
		t.Fatal(err)
	}
	if _, found := second.Get("a"); found {
		t.Error("a was deleted before the restart")
	}
	if value, _ := second.Get("b"); value != "2" {
		t.Errorf("b = %q, want 2", value)
	}
}
```

```go filename="internal/wal/wal.go" ins="21" del="20"
// Package wal appends one record per line to a log and replays them in order.
package wal

import (
	"bufio"
	"fmt"
	"io"
	"strings"
)

// Record is one change to the store.
type Record struct {
	Op    string // "set" or "del"
	Key   string
	Value string
}

// Append writes the record as a single line.
func Append(w io.Writer, r Record) error {
	// _, err := fmt.Fprintf(w, "%s %s %s\n", r.Op, r.Key, r.Value)
	_, err := fmt.Fprintf(w, "%s\t%s\t%s\n", r.Op, r.Key, r.Value)
	return err
}

// Replay reads every record from r, calling apply for each one.
func Replay(r io.Reader, apply func(Record)) error {
	scanner := bufio.NewScanner(r)
	for scanner.Scan() {
		parts := strings.SplitN(scanner.Text(), "\t", 3)
		if len(parts) != 3 {
			return fmt.Errorf("wal: malformed line %q", scanner.Text())
		}
		apply(Record{Op: parts[0], Key: parts[1], Value: parts[2]})
	}
	return scanner.Err()
}
```

:::step internal/wal/wal.go 11-16
A record is one change: set or delete, a key and a value. The log is just these, one per line, in the order they happened.
:::
:::step internal/wal/wal.go 20-22
The first format used spaces and broke on any value that had one; the second uses a tab. The old line stays in red so the change is visible in the post, not only in the history.
:::
:::step internal/wal/wal.go 26-35
Replay reads the log top to bottom and hands each record to a callback. A line that does not split into three parts is an error, not something to skip: a half-written line means the log cannot be trusted past that point.
:::
:::step internal/store/store.go 18-21
Open builds an empty map and replays the history into it through the same `apply` that normal writes use. There is one way a change reaches the map.
:::
:::step internal/store/store.go 40-49
Set appends to the log first and changes the map second. If the append fails, the map is untouched and the caller knows. That order is the whole guarantee: anything in memory is already on disk.
:::
:::step internal/store/store_test.go 9-26
One test covers the promise: write, delete, reopen from the same log, and check that the deleted key stayed deleted.
:::
:::step cmd/kv/main.go 13-18
The command opens one file for reading and appending, and passes it as both the history and the log.
:::
:::

## What this leaves out

The log grows forever, so a real store compacts it: write the current map to a new file and swap it in. It never calls `fsync`, so a crash can lose the last few writes the operating system had not flushed. And the whole map is in memory, so the data has to fit. Each of those is a small, separate change on top of this shape.
