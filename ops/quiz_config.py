"""答題 (docs/features/quiz.md): who tests it, the church invite code, and whether it is open to everyone.

Private, outside git: the invite code must never be in this public repo. A missing or broken file leaves the
quiz off for everyone and the rest of the API starts as before.
"""
import json
from pathlib import Path


def read_quiz_environment(path):
    path = Path(path)
    if not path.exists():
        return {}, 'NOT_CONFIGURED'
    try:
        config = json.loads(path.read_text(encoding='utf-8-sig'))
        if not isinstance(config, dict):
            raise ValueError('INVALID_CONFIG')
        testers = config.get('testerMemberIds', [])
        invite = config.get('inviteCode')
        launched = config.get('launched', False)
        if not isinstance(testers, list) or not all(isinstance(t, str) and t.strip() and ',' not in t for t in testers):
            raise ValueError('INVALID_TESTERS')
        if invite is not None and (not isinstance(invite, str) or not invite.strip()):
            raise ValueError('INVALID_INVITE')
        if not isinstance(launched, bool):
            raise ValueError('INVALID_LAUNCHED')
        env = {}
        if testers:
            env['QINGMU_QUIZ_TESTER_MEMBER_IDS'] = ','.join(t.strip() for t in testers)
        if invite:
            env['QINGMU_INVITE_CODE'] = invite.strip()
        if launched:
            env['QINGMU_QUIZ_LAUNCHED'] = 'true'
        return env, f'CONFIGURED testers={len(testers)} invite={"yes" if invite else "no"} launched={"yes" if launched else "no"}'
    except (OSError, ValueError, TypeError):
        return {}, 'INVALID_OPTIONAL_CONFIG'
