answer = ""


def run():
    global answer
    sales = []
    s = 42
    for i in range(20000):
        s = s * 16807 % 2147483647
        sales.append(s % 100000)

    totals = {}
    for x in sales:
        shop = "shop" + str(x % 500)
        if shop in totals:
            totals[shop] += x
        else:
            totals[shop] = x
    best = sorted(sorted(totals), key=lambda k: -totals[k])

    some = [x for x in sales if x % 3 == 0]
    done = sorted([x * 7 % 100003 for x in some])
    check = 0
    for x in done:
        check = (check * 31 + x) % 1000003
    answer = f"{best[0]} {totals[best[0]]} {best[499]} {len(done)} {check}"


def check():
    return answer
