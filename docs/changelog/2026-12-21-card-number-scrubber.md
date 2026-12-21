## Card numbers are masked before the model or the log sees them
- A new hook, `CardScrubber`, masks payment card numbers (Luhn-valid, with a known issuer's length and leading digits, unbroken or grouped) in tool results, the owner's messages and the model's answers; the assistant registers it next to the key scrubber (plan §59 R11).
- Hooks gained a warning level: `Delivery::Warn` passes the result on unchanged and writes a warning to the server log. A grouped Luhn-valid number with no known issuer only warns, and a plain digit run such as a timestamp is left alone.
