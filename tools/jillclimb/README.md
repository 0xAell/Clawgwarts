# House assignments by semester phase

Replay station eligibility across three houses and four phases. Check both sides of the workshop threshold, shared enrollment stations, external collaboration and the finals exception.

The adapter uses the TypeScript compiler to select the scene’s station catalog, phases, houses and assignment method. The sample function returns all eligible stations. Visuals, network events, random bonuses and settlement stay out of the comparison.

## Direction and timing

`npm run test:jillclimb` checks station choice and runs the real TypeScript camera math in Node and Jillclimb. It selects each of nine students before and after the tour cuts, samples motion and expression, then restores each of 36 branches for reduced motion. Coordinates are compared to four decimals. Drawing and Phaser animation are outside the VM.

A previous prototype let a movement tween finish an assignment. The next random draw could then depend on the renderer. The current scene advances arrivals at their scheduled simulation times and samples the route separately for display.

With Playwright and its Chromium browser already installed, run these from the repository root.

```sh
npm run build
node tools/jillclimb/semester.mjs
```

If Playwright is installed elsewhere, set `PLAYWRIGHT_DIR` to its package folder. The script serves the local build on loopback, blocks external browser requests and compares twelve observations from two unattended runs of `loop-lantern`. It checks simulation times, phase, day, house scores, agent activity and the simulated queue through the first rollover. It also checks that the tour really changes subjects. No wallet is needed.

## Run the check

Use Node 24 from the repository root. Install the locked development tools with `npm ci` first.

```sh
node tools/jillclimb/engine.mjs --setup
npm run replay:jillclimb
```

Setup verifies the JavaScript wrapper and Wasm from [OpenAI’s Jillclimb demo](https://jillclimb.openai.chatgpt.site/) by SHA-256. Replays use the verified cache offline. Set `JILLCLIMB_DIR` to use a directory containing the exact pinned pair. If either hash changes, stop and review both artifacts. Never commit the binaries or session snapshots.

## Try another decision

Each decision gets `house`, `phase` and `options` with the station `id`, `domain` and `baseReward`. Return an eligible `id`. The reference chooses the highest base reward. A station outside the current pool fails the experiment.

Save one JavaScript function expression in a separate file such as `../trial.js`.

```js
({options}) => options[0].id
```

Run `npm run replay:jillclimb -- --candidate ../trial.js`. Keep the policy hash and plan hash with the tested Git revision. Changed decisions are reported as differences. A bad action, a mismatched reference result or a resource failure exits nonzero.

Each decision starts from a fresh [Jillclimb](https://github.com/openai/jillclimb) checkpoint. The policy has no host callbacks. Only the trusted adapter and rule sources run in Node. The child process has a 20-second timeout per job and bounded output. The demo reports fuel on return, so the fuel check cannot interrupt a running instruction. Use reviewed local experiments only.
