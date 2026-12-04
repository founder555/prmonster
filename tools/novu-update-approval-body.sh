#!/usr/bin/env bash
# Swaps the HTML body (and, since 2026-12-05, the subject from lab/email/novu-approval-needed.subject.txt) of Novu workflow `approval-needed` (step approval-email) for
# lab/email/novu-approval-needed.html. Subject, payload schema, preferences and every other field stay as they are.
# Usage (from repo root, after the Worker serving /a/email-logo-v1.png and /a/email-monster-v1.png is live):
#   NOVU_SECRET_KEY=<Dev key>  ./tools/novu-update-approval-body.sh dev
#   NOVU_SECRET_KEY=<Prod key> ./tools/novu-update-approval-body.sh prod
# Rollback: PUT the saved novu-approval-needed.<env>.before.json back the same way.
set -euo pipefail
ENV_NAME="${1:?dev or prod}"; API="${NOVU_API_URL:-https://eu.api.novu.co}"; WF=approval-needed
: "${NOVU_SECRET_KEY:?set NOVU_SECRET_KEY for $ENV_NAME}"
H=(-H "Authorization: ApiKey $NOVU_SECRET_KEY" -H "content-type: application/json")
curl -sf "${H[@]}" "$API/v1/environments/me" | python3 -c 'import json,sys; e=json.load(sys.stdin)["data"]; print("environment:", e["name"], e["_id"])'
curl -sf "${H[@]}" "$API/v2/workflows/$WF" > "novu-approval-needed.$ENV_NAME.before.json"
python3 - "$ENV_NAME" <<'PY'
import json, sys, pathlib
env = sys.argv[1]
d = json.load(open(f"novu-approval-needed.{env}.before.json"))["data"]
body = pathlib.Path("lab/email/novu-approval-needed.html").read_text()
subj_f = pathlib.Path("lab/email/novu-approval-needed.subject.txt")
subject = subj_f.read_text().strip() if subj_f.exists() else None
assert "{{ payload.link }}" in body and "payload.items" in body
steps = []
for s in d["steps"]:
    cv = dict(s.get("controlValues") or s.get("controls", {}).get("values") or {})
    if s["stepId"] == "approval-email":
        assert cv.get("editorType") == "html", cv.get("editorType")
        cv["body"] = body
        if subject: cv["subject"] = subject  # 2026-12-05: subject matches the headline ("Three items are ready for your approval")
    steps.append({"_id": s["_id"], "stepId": s["stepId"], "name": s["name"], "type": s["type"], "controlValues": cv})
upd = {k: d[k] for k in ("name", "workflowId", "description", "tags", "active", "payloadSchema", "validatePayload", "severity") if k in d}
upd["origin"] = d.get("origin", "novu-cloud"); upd["steps"] = steps
upd["preferences"] = {"user": (d.get("preferences") or {}).get("user"), "workflow": (d.get("preferences") or {}).get("default")}
json.dump(upd, open(f"novu-approval-needed.{env}.put.json", "w"))
print("prepared", f"novu-approval-needed.{env}.put.json")
PY
read -r -p "PUT the new body to $ENV_NAME? type yes: " ok; [ "$ok" = yes ] || { echo "stopped"; exit 1; }
curl -sf -X PUT "${H[@]}" "$API/v2/workflows/$WF" --data @"novu-approval-needed.$ENV_NAME.put.json" | python3 -c 'import json,sys; d=json.load(sys.stdin)["data"]; print("updated", d["workflowId"], d.get("updatedAt"))'
echo "Now preview + test-send it in the Novu dashboard for $ENV_NAME before relying on it."
