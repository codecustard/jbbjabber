def fib(n):
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)


answer = 0


def run():
    global answer
    answer = fib(28)


def check():
    return answer
