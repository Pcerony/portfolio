import json
import subprocess
import unittest
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class Document(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.nodes = []
        self.stack = []
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        node = dict(attrs)
        node.update(tag=tag, ancestors=list(self.stack), text='')
        self.nodes.append(node)
        if tag not in {'area', 'base', 'br', 'col', 'embed', 'hr', 'img',
                       'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'}:
            self.stack.append(node)

    def handle_data(self, data):
        for node in self.stack:
            node['text'] += data

    def handle_endtag(self, tag):
        for index in range(len(self.stack) - 1, -1, -1):
            if self.stack[index]['tag'] == tag:
                self.stack = self.stack[:index]
                break


class ContentTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT / 'index.html').read_text()
        cls.doc = Document(cls.html)
        cls.ids = {n['id']: n for n in cls.doc.nodes if 'id' in n}

    def test_research_precedes_portfolio(self):
        self.assertLess(self.html.index('id="research"'),
                        self.html.index('id="portfolio"'))

    def test_four_categories_and_navigation(self):
        covers = [n for n in self.doc.nodes if n.get('class') == 'category-cover']
        categories = ('lab', 'museum', 'aws', 'student')
        self.assertEqual([n['href'] for n in covers], ['#works-' + c for c in categories])
        for category, cover in zip(categories, covers):
            key = 'works-' + category
            self.assertTrue(key in self.ids, key)
            self.assertEqual(cover['id'], 'cover-' + category)
            self.assertEqual(cover['ancestors'][-1]['class'], 'category-cover-grid')
            self.assertIn('hidden', self.ids[key])
            self.assertIn(self.ids['portfolio'], self.ids[key]['ancestors'])

    def test_museum_and_student_project_order(self):
        def projects(panel):
            return [n['data-i18n'] for n in self.doc.nodes
                    if n['tag'] == 'h3' and self.ids[panel] in n['ancestors']]

        self.assertEqual(projects('works-museum'), ['museum_mushi_title', 'practice_amino_title'])
        self.assertEqual(projects('works-student'), [
            'work_1_title', 'work_2_title', 'practice_dredger_title', 'work_3_title',
            'practice_montage_title', 'practice_memories_title', 'practice_card_title',
            'practice_cup_title', 'practice_solar_title', 'practice_braille_title', 'work_4_title',
        ])

    def test_cache_versions(self):
        for filename in ('index.html', 'viewer.html'):
            doc = Document((ROOT / filename).read_text())
            version = next(n for n in doc.nodes if n.get('name') == 'portfolio-version')
            self.assertEqual(version['content'], '20261218.1')
            for node in doc.nodes:
                url = node.get('src') or node.get('href', '')
                if url.partition('?')[0] in ('style.css', 'portfolio-gallery.js',
                                             'portfolio-translations.js', 'script.js'):
                    self.assertTrue(url.endswith('?v=' + version['content']), url)

    def test_activities_between_experience_and_research(self):
        self.assertLess(self.html.index('id="experience"'), self.html.index('id="activities"'))
        self.assertLess(self.html.index('id="activities"'), self.html.index('id="research"'))
        links = [n for n in self.doc.nodes if n['tag'] == 'a'
                 and self.ids['activities'] in n['ancestors']]
        self.assertEqual([n['href'] for n in links],
                         ['https://eye-study-recruitment.heisei.space/', 'https://rerecords.space/'])
        for link in links:
            self.assertEqual(link['target'], '_blank')
            self.assertEqual(set(link['rel'].split()), {'noopener', 'noreferrer'})

    def test_four_research_entries_last_is_not_a_link(self):
        entries = [n for n in self.doc.nodes if 'research-item' in n.get('class', '').split()]
        self.assertEqual([n['tag'] for n in entries], ['a', 'a', 'a', 'div'])
        self.assertNotIn('href', entries[-1])
        self.assertIn('SIGN Visual Attention / Visual Analytics', entries[-1]['text'])

    def test_native_controls_and_zoom(self):
        buttons = [n for n in self.doc.nodes if
                   {'lang-btn', 'social-modal-trigger'} & set(n.get('class', '').split())]
        self.assertEqual(len(buttons), 5)
        self.assertTrue(all(n['tag'] == 'button' and n['type'] == 'button' for n in buttons))
        for key in ('theme-toggle', 'qr-close'):
            self.assertTrue(self.ids[key]['aria-label'])
        dialog = self.ids['qr-modal']
        self.assertEqual(dialog['role'], 'dialog')
        self.assertEqual(dialog['aria-modal'], 'true')
        self.assertEqual(dialog['aria-labelledby'], 'qr-title')
        self.assertIn('qr-title', self.ids)
        self.assertTrue(all(n.get('title') for n in self.doc.nodes if n['tag'] == 'iframe'))
        for filename in ('index.html', 'viewer.html'):
            self.assertNotIn('user-scalable=no', (ROOT / filename).read_text())
        self.assertIn('LOADING PORTFOLIO (44 MB)', (ROOT / 'viewer.html').read_text())

    def test_two_layer_home(self):
        self.assertIn('home-page', self.ids)
        self.assertIn('detail-pages', self.ids)
        self.assertIn('research-cover', self.ids)
        self.assertIn('research-source', self.ids)
        self.assertIn('hidden', self.ids['research-source'])

    def test_hobbies_is_not_nested_in_research(self):
        self.assertTrue(self.ids['research'] not in self.ids['hobbies']['ancestors'])

    def test_only_shirt_and_bag_are_published(self):
        projects = [n for n in self.doc.nodes if n.get('data-aws-project')]
        self.assertEqual({n['data-aws-project'] for n in projects}, {'shirt', 'bag'})
        for node in projects:
            self.assertIn(self.ids['works-aws'], node['ancestors'])

    def test_details_use_second_layer_not_a_third_dialog(self):
        self.assertNotIn('project-dialog', self.ids)
        self.assertIn('portfolio-gallery.js', self.html)

    def test_lab_attribution_and_reservations(self):
        self.assertTrue('data-i18n="lab_web_role"' in self.html)
        for slot in ('lab-merchandise', 'lab-exhibition-map'):
            matches = [n for n in self.doc.nodes if n.get('data-content-slot') == slot]
            self.assertEqual(len(matches), 1)
            self.assertEqual(matches[0]['tag'], 'template')

    def test_identity_precedes_design_statement(self):
        self.assertIn('王平成', self.html)
        self.assertIn('OU HEISEI', self.html)
        self.assertLess(self.html.index('id="profile-identity"'),
                        self.html.index('data-i18n="about_text"'))
        self.assertIn('data-i18n="profile_gender_value"', self.html)

    def test_cover_media_and_badges(self):
        covers = {
            'research-cover': ('research/gaze-heatmap.png', 'botanical.svg'),
            'cover-lab': ('lab/cover.jpg', 'sodeslab.png'),
            'cover-museum': ('museum/mushi-free.jpg', 'kagakukan.svg'),
            'cover-aws': ('aws/shirt-front.jpg', 'aws.svg'),
            'cover-student': ('work1/01.png', None),
        }
        for key, (main, badge) in covers.items():
            images = [n for n in self.doc.nodes if n['tag'] == 'img'
                      and self.ids[key] in n['ancestors']]
            expected = ['./images/' + main]
            if badge:
                expected.append('./images/badges/' + badge)
            self.assertEqual([n['src'] for n in images], expected, key)
            self.assertEqual(images[0]['ancestors'][-1]['class'], 'cover-media')
            if badge:
                wrapper = images[1]['ancestors'][-1]
                self.assertIn('cover-badge', wrapper['class'].split())
                self.assertEqual(wrapper['aria-hidden'], 'true')
                self.assertEqual(images[1]['alt'], '')

    def test_lab_assets(self):
        for page in ('home', 'about', 'members', 'research', 'publications', 'lablife'):
            self.assertIn('./images/lab/' + page + '.jpg', self.html)

    def test_rejected_cases_are_not_published(self):
        for text in ('Global PBL', '儿童电影', '子ども映画'):
            self.assertNotIn(text, self.html)

    def test_local_assets_exist(self):
        for node in self.doc.nodes:
            src = node.get('src', '')
            if src and not src.startswith(('http:', 'https:')):
                self.assertTrue((ROOT / src.split('?')[0]).is_file(), src)

    def test_complete_translations(self):
        self.assertTrue((ROOT / 'portfolio-translations.js').is_file())
        javascript = """
const fs = require('node:fs');
const vm = require('node:vm');
const context = {document: {addEventListener() {}}};
vm.createContext(context);
for (const file of ['portfolio-translations.js', 'script.js']) {
  vm.runInContext(fs.readFileSync(file, 'utf8'), context);
}
process.stdout.write(vm.runInContext('JSON.stringify(translations)', context));
"""
        result = subprocess.run(['node', '-e', javascript], cwd=ROOT,
                                capture_output=True, text=True, check=True)
        translations = json.loads(result.stdout)
        for node in self.doc.nodes:
            for attribute, target in [('data-i18n-label', 'aria-label'), ('data-i18n-title', 'title')]:
                if attribute in node:
                    self.assertEqual(node[target], translations['en'][node[attribute]])
            key = node.get('data-i18n')
            if key:
                for language in ('en', 'zh', 'ja'):
                    self.assertTrue(translations[language].get(key), (language, key))
                fallback = Document('<div>' + translations['en'][key] + '</div>').nodes[0]['text']
                self.assertEqual(' '.join(node['text'].split()), ' '.join(fallback.split()), key)
        roles = {
            'en': 'Strategic Design Course (M.A. & Ph.D.)_Kyushu University',
            'zh': '战略设计课程（硕博）_九州大学',
            'ja': 'ストラテジックデザインコース（修士・博士）_九州大学',
        }
        for language, role in roles.items():
            self.assertEqual(translations[language]['exp_1_year'], '2024 - 2030')
            self.assertEqual(translations[language]['exp_1_role'], role)
            self.assertEqual(translations[language]['profile_name'], '王平成')
        self.assertIn('not visual design', translations['en']['lab_web_role'])
        self.assertEqual(translations['zh']['nav_about'], '自我介绍')
        self.assertEqual(translations['ja']['nav_about'], '自己紹介')
        self.assertEqual(translations['zh']['profile_gender_value'], '男')


if __name__ == '__main__':
    unittest.main()
