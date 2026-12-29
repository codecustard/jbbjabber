# Times one program: python3 bench/time.py bench/programs/loops.py
import importlib.util, json, sys, time

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("program", sys.argv[1])
program = importlib.util.module_from_spec(spec)
spec.loader.exec_module(program)
WARM, BATCH, TOTAL, LEAST = 0.6, 0.02, 0.7, 5
now, run = time.perf_counter, program.run

start, runs = now(), 0
while now() - start < WARM or runs < 2:
    run()
    runs += 1
start, each = now(), 0
while now() - start < BATCH:
    run()
    each += 1
times, begin = [], now()
while len(times) < LEAST or now() - begin < TOTAL:
    t = now()
    for _ in range(each):
        run()
    times.append((now() - t) / each)
times.sort()
print(json.dumps({"ms": times[len(times) // 2] * 1000, "answer": str(program.check())}))
