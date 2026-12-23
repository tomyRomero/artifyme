import re

import pytest

from app.generators import fit_prompt

STYLE = "watercolor painting, soft washes, paper texture"
# What Stable Diffusion 1.5 reads of a prompt
MAX_TOKENS = 77


def count_tokens(text):
    """Words and punctuation, and a start and an end mark, roughly as CLIP counts them."""
    return len(re.findall(r"\w+|[^\w\s]", text)) + 2


def test_the_style_follows_the_words():
    assert fit_prompt("a red couch", STYLE, MAX_TOKENS, count_tokens) == f"a red couch, {STYLE}"
    assert fit_prompt("a red couch", "", MAX_TOKENS, count_tokens) == "a red couch"


def test_a_long_description_loses_its_end_and_never_the_style():
    words = [f"word{number}" for number in range(100)]

    prompt = fit_prompt(" ".join(words), STYLE, MAX_TOKENS, count_tokens)

    assert count_tokens(prompt) == MAX_TOKENS
    kept = prompt.removesuffix(f", {STYLE}").split()
    assert prompt.endswith(f", {STYLE}")
    assert kept == words[: len(kept)]


@pytest.mark.parametrize("tokens_per_letter", [1, 3])
def test_text_without_spaces_is_cut_by_the_letter(tokens_per_letter):
    prompt = fit_prompt("猫" * 500, STYLE, MAX_TOKENS, lambda text: text.count("猫") * tokens_per_letter + 10)

    assert prompt == "猫" * (67 // tokens_per_letter) + f", {STYLE}"
