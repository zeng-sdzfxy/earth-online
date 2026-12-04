"""SQLite online backup/validation in memory; no temporary plaintext files."""
import json, sqlite3, sys
from pathlib import Path
LIMIT=64*1024*1024

def validate(db):
    db.execute("PRAGMA query_only=ON")
    if db.execute("PRAGMA integrity_check").fetchall()!=[("ok",)]:
        raise ValueError("Integrity check failed")
    if db.execute("PRAGMA foreign_key_check").fetchall():
        raise ValueError("Foreign key check failed")
    versions=[row[0] for row in db.execute("SELECT version FROM schema_versions ORDER BY version")]
    if versions not in tuple(list(range(1,n+1)) for n in range(5,29)):
        raise ValueError("Only schema v5 through v28 are supported")
    names=[row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
    required={'users','sessions','schema_versions','tasks','completions','ledger','observations','system_profiles'}
    if versions[-1]>=6:
        required.update({'memory_items','memory_context'})
    if versions[-1]>=7:
        required.update({'decision_cases','decision_versions'})
    if versions[-1]>=8:
        required.update({'weakness_scans','weakness_feedback','weakness_proposals'})
    if versions[-1]>=9:
        required.update({'conversation_preferences','conversation_archives','conversation_message_meta','growth_reports','tool_requests','tool_events'})
    if versions[-1]>=10:
        required.add('skill_tree_versions')
    if versions[-1]>=11:
        required.add('career_versions')
    if versions[-1]>=12:
        required.update({'hidden_career_records','hidden_career_versions'})
    if versions[-1]>=13:
        required.add('research_versions')
    if versions[-1]>=14:
        required.update({'research_schedule_versions','research_runs','research_release_records','research_notifications'})
    if versions[-1]>=15:
        required.update({'metric_definition_versions','metric_entry_versions','metric_operations'})
    if versions[-1]>=16:
        required.update({"attribute_definition_versions","attribute_definition_operations","observation_definition_links"})
    if versions[-1]>=25:
        required.add("task_growth_versions")
    if versions[-1]>=28:
        required.add("life_chapters")
    if versions[-1]>=27:
        required.add("user_profiles")
    if versions[-1]>=26:
        required.add("expense_records")
    if versions[-1]>=24:
        required.update({"action_preferences","action_proposals","weekly_task_windows","weekly_publications","action_evidence_links"})
    if versions[-1]>=23:
        required.update({"personal_schedule_versions","personal_instances","personal_operations","personal_backfills","personal_backfill_events"})
    if versions[-1]>=22:
        required.update({"bug_tickets","bug_ticket_versions","bug_ticket_attachments","bug_ticket_operations"})
    if versions[-1]>=21:
        required.add("calendar_reports")
    if versions[-1]>=20:
        required.update({"random_event_settings","random_event_records","random_event_operations"})
    if versions[-1]>=19:
        required.update({"hidden_task_settings","hidden_task_records","hidden_task_operations"})
    if versions[-1]>=18:
        required.update({"interests_assessments","interests_versions","interests_operations"})
    if versions[-1]>=17:
        required.update({"personality_assessments","personality_versions","personality_operations"})
    if not required.issubset(names):
        raise ValueError("Missing core tables")
    quote=lambda name:'"'+name.replace('"','""')+'"'
    counts={name:db.execute('SELECT COUNT(*) FROM '+quote(name)).fetchone()[0] for name in names}
    totals=db.execute("SELECT COALESCE(SUM(exp),0),COALESCE(SUM(coins),0),COALESCE(SUM(practice),0) FROM ledger").fetchone()
    return {'schemaVersion':versions[-1],'tables':counts,'ledger':{'exp':totals[0],'coins':totals[1],'practice':totals[2]},'attachments':'not-supported','ownerCredential':'excluded','accountRecovery':'original-password'}

try:
    mode=sys.argv[1]
    if mode=='snapshot':
        source=Path(sys.argv[2]).resolve(strict=True)
        with sqlite3.connect(source.as_uri()+'?mode=ro',uri=True,timeout=5) as src:
            if src.execute('PRAGMA page_count').fetchone()[0]*src.execute('PRAGMA page_size').fetchone()[0]>LIMIT:
                raise ValueError('Database exceeds 64 MiB limit')
            with sqlite3.connect(':memory:') as snapshot:
                # Online backup includes committed WAL records, excludes uncommitted writes.
                src.backup(snapshot)
                snapshot.execute('PRAGMA journal_mode=MEMORY')
                validate(snapshot)
                payload=bytearray(snapshot.serialize())
                # A complete standalone image has no WAL dependency after serialization.
                payload[18]=1; payload[19]=1
                if len(payload)>LIMIT: raise ValueError('Database too large')
                sys.stdout.buffer.write(payload)
    elif mode=='validate':
        payload=sys.stdin.buffer.read(LIMIT+1)
        if len(payload)>LIMIT or not payload.startswith(b'SQLite format 3\x00'):
            raise ValueError('Invalid SQLite image')
        with sqlite3.connect(':memory:') as db:
            db.deserialize(payload)
            sys.stdout.write(json.dumps(validate(db),separators=(',',':')))
    else: raise ValueError('Unknown action')
except Exception:
    # Never include SQL, user content, credential data, or source paths in errors.
    sys.stderr.write('SQLite snapshot/validation failed; verify source, schema and integrity.\n')
    sys.exit(1)
