## Library → Extend: review a sandboxed tool (rung 9)
- The packs catalogue describes each sandboxed tool: pin, allowed host functions, the module's own imports and exports, limits. `agent_wasm::describe` reads a module without running it.
- Extend lists them with a link to the switch; the rung 9 state reads from the catalogue instead of "runner only".
