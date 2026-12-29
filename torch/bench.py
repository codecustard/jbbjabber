# The same steps as bench.js, in PyTorch. One processor thread, like a web page.
import time, torch
torch.set_num_threads(1)
for sizes, batch, steps in [([196, 40, 10], 1, 3000), ([196, 40, 10], 32, 600), ([784, 128, 10], 32, 60), ([784, 1024, 10], 128, 20)]:
    row = []
    for kind in (torch.float32, torch.float64):
        net = torch.nn.Sequential(torch.nn.Linear(sizes[0], sizes[1], dtype=kind), torch.nn.ReLU(), torch.nn.Linear(sizes[1], sizes[2], dtype=kind))
        x, y = torch.rand(batch, sizes[0], dtype=kind), torch.arange(batch) % 10
        improve, wrong, best = torch.optim.SGD(net.parameters(), lr=0.01), torch.nn.CrossEntropyLoss(), 1e9
        for _ in range(7):
            t = time.perf_counter()
            for _ in range(steps):
                improve.zero_grad(); wrong(net(x), y).backward(); improve.step()
            best = min(best, time.perf_counter() - t)
        row.append(best / steps * 1e6)
    print(f"{'-'.join(map(str, sizes)):12} {batch:4} at a time   32 bit {row[0]:7.0f}   64 bit {row[1]:7.0f}")
