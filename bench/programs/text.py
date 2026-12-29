WORDS = ["moon", "diamond", "hands", "paper", "airdrop", "degen", "ape", "bag", "liquidity", "whale", "shill", "gm"]
answer = ""


def run():
    global answer
    picked = []
    s = 7
    for i in range(4000):
        s = s * 16807 % 2147483647
        picked.append(WORDS[s % 12])
    story = " ".join(picked)

    counts = {}
    turned = []
    for word in story.upper().split(" "):
        if word in counts:
            counts[word] += 1
        else:
            counts[word] = 1
        turned.append(word[::-1])

    vowels = check = 0
    for c in "-".join(turned):
        if c == "A" or c == "E" or c == "I" or c == "O" or c == "U":
            vowels += 1
        check = (check * 31 + ord(c)) % 1000003
    line = ""
    for k in sorted(counts):
        line += k + "=" + str(counts[k]) + " "
    answer = f"{line}{vowels} {check}"


def check():
    return answer
