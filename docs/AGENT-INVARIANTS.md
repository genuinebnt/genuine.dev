# Agent harness invariants

Each row is a promise the harness keeps whatever a model, a tool or a client does. The last column names the test that proves it, as `path::test_name` relative to `backend/crates/`. `python3 scripts/check-agent-invariants.py` (CI step "Agent invariants") fails when a cited test does not exist, an id is repeated, or a row has no test. To add an invariant, write the test first, then a row here; to retire one, delete the row and say why in the change log.

Plan reference: docs/AGENT-PLAN.md §59 (R9). Ids are never reused.

| Id | Invariant | Test |
|---|---|---|
| I1 | A run replayed from its log decides exactly what the live run decided, and reaches the same state. | `agent-core/src/run_tests.rs::replaying_the_log_reproduces_the_live_run_and_its_effects` |
| I2 | A run replayed through the driver ends where the driver ended. | `agent-runtime/src/runtime_tests.rs::replaying_the_log_gives_the_run_the_driver_ended_with` |
| I3 | A log holding a result for a call that was never made is refused on resume. | `agent-runtime/src/runtime_tests.rs::a_log_holding_a_result_for_a_call_never_made_is_refused_on_resume` |
| I4 | Cancel is legal in every state and always ends the run cancelled (or leaves a finished run as it is). | `agent-core/src/run_tests.rs::cancel_is_legal_in_every_state_and_always_ends_cancelled_or_stays_terminal` |
| I5 | An event that does not fit the state is refused and changes nothing. | `agent-core/src/run_tests.rs::illegal_events_are_refused_without_changing_anything` |
| I6 | A call id used twice in one step is refused. | `agent-core/src/run_tests.rs::reusing_a_call_id_in_one_step_is_refused` |
| I7 | A tool the registry does not know is denied as data and the run goes on. | `agent-core/src/run_tests.rs::an_unregistered_tool_is_denied_as_data_and_the_run_continues` |
| I8 | A tool outside the role's allow list is denied, and the model is never offered it. | `agent-runtime/src/runtime_tests.rs::a_tool_the_role_may_not_call_is_refused_as_data_and_the_run_goes_on` |
| I9 | A tool that needs the owner never runs on a no, and waits for a yes. | `agent-runtime/src/runtime_tests.rs::a_tool_that_needs_the_owner_waits_for_a_yes_and_never_runs_on_a_no` |
| I10 | A tool that asks only when the run is tainted runs at once until the run has read text from outside. | `agent-runtime/src/runtime_tests.rs::a_tool_that_asks_only_when_tainted_runs_at_once_until_the_run_has_read_outside_text` |
| I11 | Arguments that do not fit the tool's schema never reach the tool, and the model hears why. | `agent-runtime/src/runtime_tests.rs::arguments_that_do_not_fit_the_schema_never_reach_the_tool_and_the_model_hears_why` |
| I12 | A tool result cannot change the role, the policy or the limits of the run. | `agent-runtime/src/runtime_tests.rs::a_tool_result_that_claims_a_new_role_policy_or_limits_changes_none_of_them` |
| I13 | A tool that panics fails only its own call; the run goes on. | `agent-runtime/src/runtime_tests.rs::a_tool_that_panics_fails_its_own_call_and_the_run_goes_on` |
| I14 | A tool with an effect that was in flight at a crash is never run a second time. | `agent-runtime/src/runtime_tests.rs::a_tool_with_an_effect_that_was_in_flight_at_the_crash_is_not_run_again` |
| I15 | With a ledger, a finished call is answered from the record and runs once. | `agent-runtime/src/runtime_tests.rs::with_a_ledger_a_call_that_already_finished_answers_from_the_record_and_runs_once` |
| I16 | A result over the tool's size cap is refused, never silently cut. | `agent-runtime/src/runtime_tests.rs::a_result_over_the_tools_size_cap_is_refused_not_truncated` |
| I17 | A tool that runs past its timeout comes back as a timeout error. | `agent-runtime/src/runtime_tests.rs::a_tool_that_runs_past_its_timeout_comes_back_as_a_timeout_error` |
| I18 | The step limit stops the run. | `agent-core/src/run_tests.rs::the_calls_of_the_step_that_reaches_a_limit_run_before_the_run_stops` |
| I19 | The cost limit stops the run and a long run cannot overshoot it. | `agent-core/src/run_tests.rs::the_cost_limit_stops_the_run_and_cannot_be_overshot_by_a_long_run` |
| I20 | What a tool spends counts against the run and can end it before the next model call. | `agent-runtime/src/runtime_tests.rs::a_tool_that_spends_the_runs_budget_ends_the_run_before_the_model_is_asked_again` |
| I21 | Three failing tool calls in a row stop the run; a success resets the count. | `agent-core/src/run_tests.rs::three_failing_tool_calls_in_a_row_stop_the_run` |
| I22 | The second loop the detectors see stops the run; the first sends one nudge. | `agent-core/src/run_tests.rs::the_first_loop_sends_one_nudge_and_the_second_stops_the_run` |
| I23 | A refused budget pauses the run, and it goes on with the same step by itself once there is budget. | `agent-runtime/src/runtime_tests.rs::a_refused_budget_pauses_the_run_and_it_goes_on_by_itself_once_there_is_budget` |
| I24 | Stop ends the run even while the model is still thinking. | `agent-runtime/src/runtime_tests.rs::stop_ends_the_run_and_lets_go_of_the_model_call_that_was_still_thinking` |
| I25 | A provider that stops sending fails the run as a timeout; a slow one that keeps sending is not cut off. | `agent-runtime/src/runtime_tests.rs::a_provider_that_stops_sending_fails_the_run_as_a_timeout` |
| I26 | A message the owner types while a tool runs waits for the step boundary; no user turn sits between a call and its result. | `agent-runtime/src/runtime_tests.rs::a_message_typed_while_a_tool_runs_waits_for_the_step_boundary` |
| I27 | A hook that blocks keeps the tool from running, and the model hears why. | `agent-runtime/src/runtime_tests.rs::a_hook_that_blocks_stops_the_tool_from_running_and_the_model_hears_why` |
| I28 | A known secret never reaches the model or the log from a tool result. | `agent-runtime/src/runtime_tests.rs::the_scrubber_keeps_a_secret_out_of_what_the_model_and_the_log_receive` |
| I29 | A secret in the owner's own message never reaches the provider. | `agent-runtime/src/runtime_tests.rs::a_secret_in_the_owners_message_never_reaches_the_provider` |
| I30 | A model that calls `give_up` ends the run with its reason and no other call runs. | `agent-runtime/src/runtime_tests.rs::a_model_that_gives_up_ends_the_run_with_its_reason_and_runs_no_tool` |
| I31 | While a run is paused no tool starts; it carries on from the same step when resumed. | `agent-runtime/src/runtime_tests.rs::a_run_paused_while_the_model_thinks_starts_no_tool_until_resumed_then_carries_on` |
| I32 | An answer for a call nobody asked is ignored and not logged. | `agent-runtime/src/runtime_tests.rs::an_answer_for_a_call_nobody_asked_is_ignored_and_not_logged` |
| I33 | A card number in a tool result never reaches the model or the log. | `agent-runtime/src/runtime_tests.rs::a_card_number_in_a_tool_result_never_reaches_the_model_or_the_log` |
| I34 | A run that keeps needing retries stops retrying at its ceiling of 30 model calls. | `agent-runtime/src/runtime_tests.rs::a_run_that_keeps_needing_retries_stops_retrying_at_its_ceiling_of_model_calls` |
| I35 | A tool that changes something is never tried again on its own, with a ledger or without. | `agent-runtime/src/runtime_tests.rs::an_effect_is_not_tried_again_even_with_a_ledger_in_front_of_it` |
| I36 | A tool that fails the same way three times stops the run, even when other calls succeed in between. | `agent-core/src/run_tests.rs::the_same_failure_three_times_stops_the_run_even_with_successes_between` |
| I37 | A key, known or recognised by its shape, is in no stored step and no request, whether it came from a tool, the browser or the model. | `agent-runtime/src/runtime_tests.rs::no_key_is_in_the_stored_steps_or_a_request_whichever_way_it_came_in` |
| I38 | Whatever failure the provider has and at whatever step, the run ends once, does nothing twice and replays from its log. | `agent-runtime/src/runtime_tests.rs::a_provider_that_goes_down_at_any_step_ends_the_run_once_and_keeps_what_was_done` |
| I39 | Two calls a provider gave one id are both run, and neither gets the other's result. | `agent-runtime/src/runtime_tests.rs::a_provider_that_numbers_its_calls_from_the_start_again_gets_each_of_them_run` |
| I40 | A call that is not one whole object runs no tool, here or in the browser. | `agent-runtime/src/runtime_tests.rs::a_call_that_is_not_one_whole_object_never_reaches_a_tool_here_or_in_the_browser` |
