package com.example.trainer.judge;

import com.example.trainer.judge.JavaCompilerService.CompileError;
import com.example.trainer.judge.Linter.LintResult;
import com.example.trainer.judge.ResultParser.TestResult;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

/** JSON response of /api/run. Null fields are omitted, so each verdict keeps the shape the UI expects. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record JudgeResult(String verdict, String mode, Integer passed, Integer total, List<TestResult> tests,
                          List<LintResult> lint, String message, Long compileMs, Long timeMs, List<CompileError> errors) {

    static JudgeResult internalError(String message) {
        return new JudgeResult("Internal Error", null, null, null, null, null, message, null, null, null);
    }

    static JudgeResult compilationError(List<CompileError> errors, long timeMs) {
        return new JudgeResult("Compilation Error", null, null, null, null, null, null, null, timeMs, errors);
    }
}
