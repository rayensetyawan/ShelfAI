# run_all.py
# Runs all the tests and all the checks, one after another.
# Every result is saved in test_results/.
#
#   python run_all.py                              run everything
#   python run_all.py old_best.pt new_best.pt      also compare model files (check 5)

import subprocess
import sys
from pathlib import Path

folder = Path(__file__).resolve().parent
results = folder / "test_results"
results.mkdir(exist_ok=True)

steps = [
    ("Automated tests", [sys.executable, "-m", "pytest", "-v", "-p", "no:cacheprovider"]),
    ("Check 1: AI vs hand-drawn boxes", [sys.executable, "scripts/check_1_ai_vs_hand_boxes.py"]),
    ("Check 2: counts and SOS vs manual count", [sys.executable, "scripts/check_2_counts_and_sos.py"]),
    ("Check 3: bad photos", [sys.executable, "scripts/check_3_bad_photos.py"]),
    ("Check 4: team photos", [sys.executable, "scripts/check_4_team_photos.py"]),
    ("Check 6: final folder", [sys.executable, "scripts/check_6_final_folder.py"]),
]
if len(sys.argv) > 1:
    steps.append(("Check 5: compare models", [sys.executable, "scripts/check_5_compare_models.py"] + sys.argv[1:]))

summary = []
failed = False
for name, command in steps:
    print("Running:", name, "...")
    run = subprocess.run(command, cwd=folder, capture_output=True, text=True)
    # save everything the step printed, so it can be read later
    log_name = name.split(":")[0].lower().replace(" ", "_") + "_output.txt"
    (results / log_name).write_text(run.stdout + run.stderr, encoding="utf-8")
    status = "OK" if run.returncode == 0 else "PROBLEM (see " + log_name + ")"
    failed = failed or run.returncode != 0
    print("   ", status)
    summary.append("- " + name + ": " + status)
    if name == "Automated tests":
        # the last line of pytest says e.g. "29 passed, 5 xfailed"
        last_line = run.stdout.strip().splitlines()[-1].strip("= ")
        summary.append("  " + last_line)

text = "# Test run summary\n\n" + "\n".join(summary) + "\n\nXFAIL = unresolved identity target; see validation_report/CURRENT_VALIDATION_2026-12-17.md.\n"
(results / "SUMMARY.md").write_text(text, encoding="utf-8")
print()
print(text)
if failed:
    sys.exit(1)
