def longest(limit):
    best = at = 0
    for i in range(limit):
        n, steps = i + 1, 0
        while n != 1:
            if n % 2 == 0:
                n //= 2
            else:
                n = n * 3 + 1
            steps += 1
        if steps > best:
            best, at = steps, i + 1
    return at * 1000 + best


answer = 0


def run():
    global answer
    answer = longest(30000)


def check():
    return answer
