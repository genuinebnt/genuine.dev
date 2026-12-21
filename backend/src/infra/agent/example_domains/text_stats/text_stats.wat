;; text_stats: counts the words and sentences of a passage and says how long it takes to read.
;;
;; The tool's input is the compact JSON the host writes, {"text":"..."}; the module reads the string after the first `:"`,
;; up to its closing quote. A JSON escape (\n, \", \u00e9) counts as a separator. A word is a run of ASCII letters, digits,
;; apostrophes or non-ASCII bytes; a sentence is ended by one or more of . ! ? straight after a word. Reading time is
;; 230 words a minute, rounded up.
;;
;; Calling convention (agent-domain's `wasm` module): export `memory`, `alloc(len) -> ptr` and `run(ptr, len) -> (out_ptr << 32 | out_len)`.
;; This module imports nothing, so it can reach nothing: it is pure arithmetic over its input.
(module
  (memory (export "memory") 1)

  ;; Fixed pieces of the answer, below the heap.
  (data (i32.const 512) "{\"words\":")
  (data (i32.const 528) ",\"sentences\":")
  (data (i32.const 544) ",\"reading_minutes\":")
  (data (i32.const 572) "}")

  ;; The heap starts above the fixed text; the answer is built at address 0.
  (global $heap (mut i32) (i32.const 1024))

  ;; A bump allocator: the host asks once for room for the input. -1 when memory cannot grow.
  (func (export "alloc") (param $len i32) (result i32)
    (local $ptr i32) (local $end i32) (local $missing i32)
    (local.set $ptr (global.get $heap))
    (local.set $end (i32.add (local.get $ptr) (local.get $len)))
    (if (i32.lt_u (local.get $end) (local.get $ptr)) (then (return (i32.const -1))))
    (if (i32.gt_u (local.get $end) (i32.mul (memory.size) (i32.const 65536)))
      (then
        (local.set $missing
          (i32.div_u (i32.add (i32.sub (local.get $end) (i32.mul (memory.size) (i32.const 65536))) (i32.const 65535))
                     (i32.const 65536)))
        (if (i32.eq (memory.grow (local.get $missing)) (i32.const -1)) (then (return (i32.const -1))))))
    (global.set $heap (local.get $end))
    (local.get $ptr))

  ;; Writes the decimal digits of $n at $dst and returns the address after them.
  (func $put_number (param $dst i32) (param $n i32) (result i32)
    (local $digits i32) (local $rest i32) (local $at i32)
    (local.set $digits (i32.const 1))
    (local.set $rest (local.get $n))
    (block $counted
      (loop $count
        (br_if $counted (i32.lt_u (local.get $rest) (i32.const 10)))
        (local.set $rest (i32.div_u (local.get $rest) (i32.const 10)))
        (local.set $digits (i32.add (local.get $digits) (i32.const 1)))
        (br $count)))
    (local.set $at (i32.add (local.get $dst) (local.get $digits)))
    (loop $write
      (local.set $at (i32.sub (local.get $at) (i32.const 1)))
      (i32.store8 (local.get $at) (i32.add (i32.const 48) (i32.rem_u (local.get $n) (i32.const 10))))
      (local.set $n (i32.div_u (local.get $n) (i32.const 10)))
      (br_if $write (i32.gt_u (local.get $at) (local.get $dst))))
    (i32.add (local.get $dst) (local.get $digits)))

  (func (export "run") (param $ptr i32) (param $len i32) (result i64)
    (local $i i32) (local $end i32) (local $c i32) (local $in_word i32)
    (local $words i32) (local $sentences i32) (local $out i32)
    (local.set $i (local.get $ptr))
    (local.set $end (i32.add (local.get $ptr) (local.get $len)))

    ;; Find the opening of the string: the first `:"`.
    (block $opened
      (loop $seek
        (br_if $opened (i32.ge_u (i32.add (local.get $i) (i32.const 1)) (local.get $end)))
        (if (i32.and
              (i32.eq (i32.load8_u (local.get $i)) (i32.const 58))
              (i32.eq (i32.load8_u (i32.add (local.get $i) (i32.const 1))) (i32.const 34)))
          (then (local.set $i (i32.add (local.get $i) (i32.const 2))) (br $opened)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $seek)))
    ;; No opening found: scan nothing.
    (if (i32.ge_u (local.get $i) (local.get $end)) (then (local.set $i (local.get $end))))

    (block $closed
      (loop $scan
        (br_if $closed (i32.ge_u (local.get $i) (local.get $end)))
        (local.set $c (i32.load8_u (local.get $i)))
        (br_if $closed (i32.eq (local.get $c) (i32.const 34)))
        (if (i32.eq (local.get $c) (i32.const 92))
          (then
            ;; An escape is a separator; `\u` is followed by four more bytes.
            (local.set $in_word (i32.const 0))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (if (i32.and
                  (i32.lt_u (local.get $i) (local.get $end))
                  (i32.eq (i32.load8_u (local.get $i)) (i32.const 117)))
              (then (local.set $i (i32.add (local.get $i) (i32.const 4)))))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $scan)))
        (if (i32.or
              (i32.or
                (i32.and (i32.ge_u (local.get $c) (i32.const 48)) (i32.le_u (local.get $c) (i32.const 57)))
                (i32.and
                  (i32.ge_u (i32.or (local.get $c) (i32.const 32)) (i32.const 97))
                  (i32.le_u (i32.or (local.get $c) (i32.const 32)) (i32.const 122))))
              (i32.or (i32.ge_u (local.get $c) (i32.const 128)) (i32.eq (local.get $c) (i32.const 39))))
          (then
            (if (i32.eqz (local.get $in_word))
              (then
                (local.set $in_word (i32.const 1))
                (local.set $words (i32.add (local.get $words) (i32.const 1))))))
          (else
            (if (i32.and
                  (local.get $in_word)
                  (i32.or
                    (i32.or (i32.eq (local.get $c) (i32.const 46)) (i32.eq (local.get $c) (i32.const 33)))
                    (i32.eq (local.get $c) (i32.const 63))))
              (then (local.set $sentences (i32.add (local.get $sentences) (i32.const 1)))))
            (local.set $in_word (i32.const 0))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $scan)))

    ;; {"words":N,"sentences":N,"reading_minutes":N}
    (memory.copy (i32.const 0) (i32.const 512) (i32.const 9))
    (local.set $out (call $put_number (i32.const 9) (local.get $words)))
    (memory.copy (local.get $out) (i32.const 528) (i32.const 13))
    (local.set $out (call $put_number (i32.add (local.get $out) (i32.const 13)) (local.get $sentences)))
    (memory.copy (local.get $out) (i32.const 544) (i32.const 19))
    (local.set $out
      (call $put_number
        (i32.add (local.get $out) (i32.const 19))
        (i32.div_u (i32.add (local.get $words) (i32.const 229)) (i32.const 230))))
    (memory.copy (local.get $out) (i32.const 572) (i32.const 1))
    (i64.extend_i32_u (i32.add (local.get $out) (i32.const 1)))))
