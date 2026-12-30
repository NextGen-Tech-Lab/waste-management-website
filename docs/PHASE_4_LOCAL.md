# Local fleet comparison

## Run the demo

Use the [Phase 3 local setup](PHASE_3_LOCAL.md) with the backend release label `RELEASE_ID=local-phase-4`. The comparison tab requires an admin login, `LOCAL_DEMO=1` and a loopback MongoDB connection. The database account must be able to create and drop temporary collections in `ecomanage_replay`. No external service is needed for the replay.

1. Open **Admin → Comparison**. Choose **Normal service** and **Run comparison**. Each click starts three accelerated, identical ten-minute traces.
2. Switch between runs. Review the matching pickup count, write reduction and connected update gap. Change the chart to estimated JSON bytes or write batches. Expand the per-minute table.
3. Choose **Interruption & recovery**. The second scenario pauses and resumes a truck serving Guindy, skips viewer polls for 20 seconds and restores the simulated fleet from a database checkpoint at minute six. A waiting job is valid when the alternate truck is already busy.
4. Download each scenario as CSV before leaving the tab. Results live in browser memory until the comparison component closes. Switch back to Analytics to resume the live view.

## What the experiment measures

The same four road loops, ten bin seeds, dispatch planner, fill model, truck movement and pickup logic drive both schedules. Three reports from two simulated residents arrive at minute one. Each run advances 240 times in 2.5-second increments. Only the write policy changes.

- **Baseline** writes all ten bins and four trucks every tick. It reconstructs the original periodic schedule using the current document shapes. It excludes extra event writes the old system might also have made.
- **Optimized** stores the checkpoint and changed bin, vehicle and route records every 30 seconds or sooner on relevant events. It also saves at the end and before the planned restore. Pickup IDs in the persisted ledger must match the observed events in sequence without duplicates.
- **Database counts** come from acknowledged MongoDB updates and upserts. Each run uses a new temporary collection and drops it in a cleanup block. The test excludes reads, collection setup and deletion. A write batch is one application bulk-write call. Estimated payload is the UTF-8 JSON size of the update operations before the scratch adapter changes their keys. It excludes driver framing and network overhead.
- **Timing** uses a simulated clock and a visible viewer polling every three seconds. The connected gap measures the largest difference between consecutive published simulation timestamps outside the outage. It does not measure browser rendering, internet latency or provider availability. The restore exercises serialization and reload in the same process.
- **Threshold exposure** sums time at or above 85% across all bins. Ten bins above threshold for one second would contribute ten bin-seconds. The write experiment does not compare different dispatch algorithms.

## Local results

| Scenario | Repeats | Baseline writes | Optimized writes | Reduction | Pickups saved | Connected gap | Gap including outage |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Normal | 3 | 3,360 | 363 | 89.2% | 3/3 | 5 s | 5 s |
| Interruption and recovery | 3 | 3,360 | 376 | 88.8% | 3/3 | 5 s | 25 s |

Figures are per run. The repeated fixed inputs check reproducibility, not variability in real municipal demand. Both scenarios met the local gates of at least 80% fewer writes, matching pickup IDs and a connected gap of 15 seconds or less. Reduced document writes alone cannot establish cloud cost savings.

Run `node --test` inside the backend directory to check deterministic replay, event integrity, incomplete writes and the earlier dispatch and recovery rules.
