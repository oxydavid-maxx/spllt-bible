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

    def test_practice_forms_are_answer_links_only(self):
        env, status = self.read({'practiceForms': ['https://docs.google.com/forms/d/e/abc/viewform']})
        self.assertEqual(env, {'QINGMU_QUIZ_PRACTICE_FORMS': 'https://docs.google.com/forms/d/e/abc/viewform'})
        self.assertIn('practice=1', status)
        self.assertEqual(self.read({'practiceForms': ['https://example.com/x']}), ({}, 'INVALID_OPTIONAL_CONFIG'))

    def test_a_broken_file_turns_nothing_on(self):
        for value in ['not json', [], {'testerMemberIds': 'a,b'}, {'inviteCode': 5}, {'launched': 'yes'}, {'testerMemberIds': ['a,b']}]:
            self.assertEqual(self.read(value), ({}, 'INVALID_OPTIONAL_CONFIG'))


if __name__ == '__main__':
    unittest.main()
