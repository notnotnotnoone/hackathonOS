// Plain-node check for tools/globs.js. Run with: node scripts/test_globs.js
'use strict';
const { match, firstMatch } = require('../tools/globs');
let checks = 0;
const t = (cond, msg) => { if (!cond) throw new Error('ASSERT FAILED: ' + msg); checks += 1; console.log('  ok - ' + msg); };

t(match('package.json', 'package.json'), 'plain name at root');
t(match('package.json', 'web/package.json'), 'plain name at any depth');
t(!match('/package.json', 'web/package.json'), 'leading slash anchors to the root');
t(match('/package.json', 'package.json'), 'anchored matches at the root');
t(match('*.md', 'docs/notes/readme.md'), '*.md matches at any depth');
t(!match('*.md', 'readme.mdx'), '*.md does not match .mdx');
t(match('src/types/**', 'src/types/map.ts'), '** matches one level down');
t(match('src/types/**', 'src/types/deep/er/map.ts'), '** matches any depth');
t(!match('src/types/**', 'src/typesafe/map.ts'), '** respects folder names');
t(match('docs/', 'docs/a/b.txt'), 'trailing slash means everything under it');
t(match('src/**/index.ts', 'src/index.ts'), '**/ can match zero folders');
t(match('src/**/index.ts', 'src/a/b/index.ts'), '**/ can match many folders');
t(match('a?c.js', 'abc.js') && !match('a?c.js', 'a/c.js'), '? is one non-slash character');
const BS = String.fromCharCode(92);
t(match('src' + BS + '*.ts', 'src/a.ts'), 'backslashes in patterns are treated as slashes');
t(match('web/src/App.tsx', '.' + BS + 'web' + BS + 'src' + BS + 'App.tsx'), 'file paths with backslashes and ./ are normalised');
t(firstMatch(['*.css', 'package.json'], 'x/package.json') === 'package.json', 'firstMatch returns the matching pattern');
t(firstMatch(['*.css'], 'x.js') === null, 'firstMatch returns null when nothing matches');
t(!match('', 'a'), 'empty pattern matches nothing');
console.log(`\n${checks} checks passed`);
