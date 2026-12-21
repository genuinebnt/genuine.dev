;; A sandboxed tool, written by hand so every instruction can be read (docs/AGENT-WASM.md).
;;
;; Input:  a JSON text with whole numbers in it, such as {"numbers":[3,4,5]}
;; Output: {"sum":12}
;;
;; It adds up every run of ASCII digits in the input, which is exactly the numbers of a list of non-negative whole numbers.
;; Sums wrap at 2^64: the contract's schema keeps the numbers small. It imports nothing, so it asks the host for nothing.
(module
  (memory (export "memory") 2)

  ;; The host writes the input here; the answer is built at 120000, past any input the contract's limit lets in.
  (func (export "alloc") (param $len i32) (result i32)
    (i32.const 1024))

  (data (i32.const 120000) "{\"sum\":")

  (func (export "run") (param $ptr i32) (param $len i32) (result i64)
    (local $i i32) (local $c i32) (local $num i64) (local $sum i64) (local $inside i32)
    (local $digits i32) (local $rest i64) (local $at i32)

    ;; Add up each maximal run of digits.
    (block $done
      (loop $scan
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $c (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))
        (if (i32.and (i32.ge_u (local.get $c) (i32.const 48)) (i32.le_u (local.get $c) (i32.const 57)))
          (then
            (local.set $num
              (i64.add
                (i64.mul (local.get $num) (i64.const 10))
                (i64.extend_i32_u (i32.sub (local.get $c) (i32.const 48)))))
            (local.set $inside (i32.const 1)))
          (else
            (if (local.get $inside)
              (then
                (local.set $sum (i64.add (local.get $sum) (local.get $num)))
                (local.set $num (i64.const 0))
                (local.set $inside (i32.const 0))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $scan)))
    (if (local.get $inside)
      (then (local.set $sum (i64.add (local.get $sum) (local.get $num)))))

    ;; How many digits the sum has.
    (local.set $digits (i32.const 1))
    (local.set $rest (local.get $sum))
    (block $counted
      (loop $count
        (br_if $counted (i64.lt_u (local.get $rest) (i64.const 10)))
        (local.set $rest (i64.div_u (local.get $rest) (i64.const 10)))
        (local.set $digits (i32.add (local.get $digits) (i32.const 1)))
        (br $count)))

    ;; Write them from the last to the first, then close the object.
    (local.set $at (i32.add (i32.const 120007) (i32.sub (local.get $digits) (i32.const 1))))
    (local.set $rest (local.get $sum))
    (loop $write
      (i32.store8 (local.get $at)
        (i32.add (i32.const 48) (i32.wrap_i64 (i64.rem_u (local.get $rest) (i64.const 10)))))
      (local.set $rest (i64.div_u (local.get $rest) (i64.const 10)))
      (local.set $at (i32.sub (local.get $at) (i32.const 1)))
      (br_if $write (i64.ne (local.get $rest) (i64.const 0))))
    (i32.store8 (i32.add (i32.const 120007) (local.get $digits)) (i32.const 125))

    ;; (address << 32) | length
    (i64.or
      (i64.shl (i64.const 120000) (i64.const 32))
      (i64.extend_i32_u (i32.add (i32.const 8) (local.get $digits))))))
