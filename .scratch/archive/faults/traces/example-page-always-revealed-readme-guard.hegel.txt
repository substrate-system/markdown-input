property: example-page-always-revealed
test id: example-page-always-revealed-readme-guard
test file: test/chaos/host-env-demo.test.ts
browser: chromium
node: v26.11.1
hegel engine: 0.53.9
seed: 2915236105021257412
repro: CHAOS_REPRO='example-page-always-revealed-readme-guard=AAMAAAAACgEAAAAEAAoBAAAAAAEA' node --test test/chaos/host-env-demo.test.ts

--- hegel report ---
const script_1 = { kind: "hang", at: 0 };
const guardFirst_1 = false;

To reproduce this failure, replay it with the Hegel builder:
    .reproduceFailure("AAMAAAAACgEAAAAEAAoBAAAAAAEA")

--- error ---
Error: still hidden after 5000 ms
    at file:///Users/nick/code/markdown-input/test/chaos/host-env-demo.test.ts:287:15
    at async runTestCaseAsync (file:///Users/nick/code/markdown-input/node_modules/@hegeldev/hegel/dist/runnerCore.js:392:9)
    at async Hegel.run (file:///Users/nick/code/markdown-input/node_modules/@hegeldev/hegel/dist/runnerCore.js:839:32)
    at async TestContext.<anonymous> (file:///Users/nick/code/markdown-input/test/chaos/harness/property.ts:131:13)
    at async Test.run (node:internal/test_runner/test:1409:7)
    at async Test.processPendingSubtests (node:internal/test_runner/test:974:7)
