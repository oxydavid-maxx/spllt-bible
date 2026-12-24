import json
from pathlib import Path
import tempfile
import unittest

from quiz_config import read_quiz_environment


class QuizConfigurationTest(unittest.TestCase):
    def read(self, value):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'quiz-runtime-config.json'
            path.write_text(value if isinstance(value, str) else json.dumps(value), encoding='utf-8')
            return read_quiz_environment(path)

    def test_missing_file_keeps_the_quiz_off(self):
        with tempfile.TemporaryDirectory() as directory:
            self.assertEqual(read_quiz_environment(Path(directory) / 'absent.json'), ({}, 'NOT_CONFIGURED'))

    def test_testers_and_invite_code_are_passed_without_launching(self):
        env, status = self.read({'testerMemberIds': ['member-a', ' member-b '], 'inviteCode': 'code'})
        self.assertEqual(env, {'QINGMU_QUIZ_TESTER_MEMBER_IDS': 'member-a,member-b', 'QINGMU_INVITE_CODE': 'code'})
        self.assertNotIn('code', status)

    def test_launch_is_explicit(self):
        env, _ = self.read({'launched': True})
        self.assertEqual(env, {'QINGMU_QUIZ_LAUNCHED': 'true'})

    def test_open_trial_is_explicit_and_launches_nothing(self):
        env, status = self.read({'openTrial': True})
        self.assertEqual(env, {'QINGMU_QUIZ_OPEN_TRIAL': 'true'})
        self.assertIn('launched=no openTrial=yes', status)
        self.assertEqual(self.read({'openTrial': 'yes'}), ({}, 'INVALID_OPTIONAL_CONFIG'))

    def test_practice_forms_are_answer_links_only(self):
        env, status = self.read({'practiceForms': ['https://docs.google.com/forms/d/e/abc/viewform']})
        self.assertEqual(env, {'QINGMU_QUIZ_PRACTICE_FORMS': 'https://docs.google.com/forms/d/e/abc/viewform'})
        self.assertIn('practice=1 refresh=no', status)
        self.assertEqual(self.read({'practiceForms': ['https://example.com/x']}), ({}, 'INVALID_OPTIONAL_CONFIG'))

    def test_a_broken_file_turns_nothing_on(self):
        for value in ['not json', [], {'testerMemberIds': 'a,b'}, {'inviteCode': 5}, {'launched': 'yes'}, {'testerMemberIds': ['a,b']}]:
            self.assertEqual(self.read(value), ({}, 'INVALID_OPTIONAL_CONFIG'))


if __name__ == '__main__':
    unittest.main()


def test_refresh_url_is_the_owner_script_only(tmp_path):
    import json
    from quiz_config import read_quiz_environment
    path = tmp_path / 'quiz.json'
    path.write_text(json.dumps({'refreshUrl': 'https://script.google.com/macros/s/abc/exec'}), encoding='utf-8')
    env, status = read_quiz_environment(path)
    assert env == {'QINGMU_QUIZ_REFRESH_URL': 'https://script.google.com/macros/s/abc/exec'} and status.endswith('refresh=yes')
    path.write_text(json.dumps({'refreshUrl': 'https://example.com/x'}), encoding='utf-8')
    assert read_quiz_environment(path) == ({}, 'INVALID_OPTIONAL_CONFIG')
