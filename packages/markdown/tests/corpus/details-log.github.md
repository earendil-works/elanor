The run finished. Here is what it printed, step by step.

<details>
<summary>The full log</summary>

The first step installed the packages with `pnpm install`, which took about a minute on a cold cache and a few seconds after that.

The second step built the design tokens and the fonts, then the components, each package in the order the workspace lists them.

The third step ran the unit tests in Node, then the browser tests in *Chromium*, with the timing tests last and alone.

1. Install the packages.
2. Build what the tests read.
3. Run the tests: **all** of them passed.

```sh
pnpm --filter <package> test
```

Each step wrote its output to the log, and the log kept the last thousand lines of each, which is where the numbers below come from.

The unit tests took eighteen seconds, the browser tests forty, and the timing tests a minute and a half, mostly waiting for the machine to settle.

<p align="center"><img src="https://example.com/chart.png" alt="Durations" width="200"></p>

After the chart, the log lists the slowest tests, each with its file and how long it took, the slowest first.

The slowest was a streaming test that writes every prefix of a long answer, which it does for each answer of the corpus in turn.

- Test 1 of the slowest ten took 4 seconds, most of it waiting.
- Test 2 of the slowest ten took 5 seconds, most of it waiting.
- Test 3 of the slowest ten took 6 seconds, most of it waiting.
- Test 4 of the slowest ten took 7 seconds, most of it waiting.
- Test 5 of the slowest ten took 8 seconds, most of it waiting.
- Test 6 of the slowest ten took 9 seconds, most of it waiting.
- Test 7 of the slowest ten took 10 seconds, most of it waiting.
- Test 8 of the slowest ten took 11 seconds, most of it waiting.
- Test 9 of the slowest ten took 12 seconds, most of it waiting.
- Test 10 of the slowest ten took 13 seconds, most of it waiting.
- Test 11 of the slowest ten took 14 seconds, most of it waiting.
- Test 12 of the slowest ten took 15 seconds, most of it waiting.
- Test 13 of the slowest ten took 16 seconds, most of it waiting.
- Test 14 of the slowest ten took 17 seconds, most of it waiting.
- Test 15 of the slowest ten took 18 seconds, most of it waiting.
- Test 16 of the slowest ten took 19 seconds, most of it waiting.
- Test 17 of the slowest ten took 20 seconds, most of it waiting.
- Test 18 of the slowest ten took 21 seconds, most of it waiting.
- Test 19 of the slowest ten took 22 seconds, most of it waiting.
- Test 20 of the slowest ten took 23 seconds, most of it waiting.
- Test 21 of the slowest ten took 24 seconds, most of it waiting.
- Test 22 of the slowest ten took 25 seconds, most of it waiting.
- Test 23 of the slowest ten took 26 seconds, most of it waiting.
- Test 24 of the slowest ten took 27 seconds, most of it waiting.
- Test 25 of the slowest ten took 28 seconds, most of it waiting.
- Test 26 of the slowest ten took 29 seconds, most of it waiting.
- Test 27 of the slowest ten took 30 seconds, most of it waiting.
- Test 28 of the slowest ten took 31 seconds, most of it waiting.
- Test 29 of the slowest ten took 32 seconds, most of it waiting.
- Test 30 of the slowest ten took 33 seconds, most of it waiting.

</details>

That was the whole run.
