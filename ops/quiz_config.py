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
        # 試用不用登記 (2026-12-24, 2027-01-01 起沒有作用): the switch in 我的帳戶 for every member.
        open_trial = config.get('openTrial', False)
        # 練習表單 (2026-12-14, 暫時；2027-01-01 前拿掉): test copies of past forms, answer links only.
        practice = config.get('practiceForms', [])
        # 答題 2027: the owner's script answers here and reads one day's form when asked (tools/quiz/quiz-responses.gs).
        refresh = config.get('refreshUrl')
        if not isinstance(testers, list) or not all(isinstance(t, str) and t.strip() and ',' not in t for t in testers):
            raise ValueError('INVALID_TESTERS')
        if invite is not None and (not isinstance(invite, str) or not invite.strip()):
            raise ValueError('INVALID_INVITE')
        if not isinstance(launched, bool) or not isinstance(open_trial, bool):
            raise ValueError('INVALID_LAUNCHED')
        if not isinstance(practice, list) or not all(isinstance(u, str) and u.startswith('https://docs.google.com/forms/d/e/') and ',' not in u for u in practice):
            raise ValueError('INVALID_PRACTICE')
        if refresh is not None and (not isinstance(refresh, str) or not refresh.startswith('https://script.google.com/macros/s/')):
            raise ValueError('INVALID_REFRESH')
        env = {}
        if refresh:
            env['QINGMU_QUIZ_REFRESH_URL'] = refresh.strip()
        if testers:
            env['QINGMU_QUIZ_TESTER_MEMBER_IDS'] = ','.join(t.strip() for t in testers)
        if invite:
            env['QINGMU_INVITE_CODE'] = invite.strip()
        if launched:
            env['QINGMU_QUIZ_LAUNCHED'] = 'true'
        if open_trial:
            env['QINGMU_QUIZ_OPEN_TRIAL'] = 'true'
        if practice:
            env['QINGMU_QUIZ_PRACTICE_FORMS'] = ','.join(u.strip() for u in practice)
        return env, f'CONFIGURED testers={len(testers)} invite={"yes" if invite else "no"} launched={"yes" if launched else "no"} openTrial={"yes" if open_trial else "no"} practice={len(practice)} refresh={"yes" if refresh else "no"}'
    except (OSError, ValueError, TypeError):
        return {}, 'INVALID_OPTIONAL_CONFIG'
