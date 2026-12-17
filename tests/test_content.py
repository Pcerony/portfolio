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
        covers = {n.get('href'): n for n in self.doc.nodes
                  if n.get('class') == 'category-cover'}
        categories = ('koto', 'mono', 'lab', 'aws')
        self.assertEqual(list(covers), ['#works-' + category for category in categories])
        for category in categories:
            key = 'works-' + category
            self.assertTrue(key in self.ids, key)
            self.assertEqual(covers['#' + key]['id'], 'cover-' + category)
            self.assertIn('hidden', self.ids[key])
            self.assertIn(self.ids['portfolio'], self.ids[key]['ancestors'])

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

    def test_real_research_and_lab_assets(self):
        research_image = next(n for n in self.doc.nodes if n['tag'] == 'img'
                              and self.ids['research-cover'] in n['ancestors'])
        self.assertEqual(research_image['src'], './images/research/gaze-heatmap.png')
        lab_image = next(n for n in self.doc.nodes if n['tag'] == 'img'
                         and self.ids['cover-lab'] in n['ancestors'])
        self.assertEqual(lab_image['src'], './images/lab/logo.png')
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
