# Works out the right answers for tests/torch.js with PyTorch. Only needed again if
# the cases below change: python3 tests/torch-answers.py > tests/torch.json
import json, math, torch
torch.set_default_dtype(torch.float64)
def fill(r, c, k): return torch.tensor([[math.sin(i * 1.7 + j * 0.9 + k) for j in range(c)] for i in range(r)], requires_grad=True)
flat = lambda t: t.detach().flatten().tolist()
out = {}
def case(name, f, *shapes):
    ps = [fill(r, c, k) for k, (r, c) in enumerate(shapes)]
    loss = f(*ps); loss.backward()
    out[name] = {'loss': loss.item(), 'grads': [flat(p.grad) for p in ps]}
F = torch.nn.functional
answers = torch.tensor([2, 0, 1])
case('linear', lambda x, w, b: (x @ w + b).sum(), (3, 4), (4, 2), (1, 2))
case('matmul', lambda a, b: ((a @ b) * (a @ b)).mean(), (3, 4), (4, 2))
case('add row', lambda a, b: ((a + b) * a).sum(), (3, 4), (1, 4))
case('minus one', lambda a, b: ((a - b) * (a - b)).mean(), (3, 4), (1, 1))
case('times itself', lambda a: (a * a * a).sum(), (3, 4))
case('relu', lambda a: (torch.relu(a) * a).sum(), (3, 4))
case('tanh', lambda a: torch.tanh(a).sum(), (3, 4))
case('sigmoid', lambda a: (torch.sigmoid(a) * a).mean(), (3, 4))
case('which', lambda a: F.cross_entropy(a, answers), (3, 4))
case('numbers', lambda a, b: F.mse_loss(a, b), (3, 4), (3, 4))
def net(x, w1, b1, w2, b2, w3, b3): return F.cross_entropy(torch.tanh(torch.relu(x @ w1 + b1) @ w2 + b2) @ w3 + b3, answers)
shapes = [(3, 5), (5, 6), (1, 6), (6, 4), (1, 4), (4, 3), (1, 3)]
case('deep', net, *shapes)
for name, opt in [('adam', lambda p: torch.optim.Adam(p, lr=0.05)), ('sgd', lambda p: torch.optim.SGD(p, lr=0.05))]:
    ps = [fill(r, c, k) for k, (r, c) in enumerate(shapes)]
    o, losses = opt(ps[1:]), []
    for _ in range(20):
        o.zero_grad(); l = net(*ps); l.backward(); o.step(); losses.append(l.item())
    out[name] = {'losses': losses, 'w': flat(ps[1])}
print(json.dumps(out, separators=(',', ':')))
