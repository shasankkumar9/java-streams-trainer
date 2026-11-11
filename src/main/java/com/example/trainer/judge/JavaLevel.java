package com.example.trainer.judge;

/** A language level the learner can pick; {@code id} is passed to {@code javac --release}. */
public record JavaLevel(int id, String label) {}
