import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
from kit import *
import people
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.environ.get('VEND_OUT') or os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'assets', 'vendors'))
ids = [a for a in argv if not a.startswith('-')] or list(people.PEOPLE); bare = '--bare' in argv or '--head' in argv
import kit
if '--head' in argv: kit.REG = ('head',)
for i in ids:
    bpy.ops.wm.read_factory_settings(use_empty=True); np.random.seed(1)
    parts, per, meta = people.PEOPLE[i](bare); bake_ao(parts, 12 if '--fast' in argv or bare else 28); export(os.path.join(OUT, i + '.bin'), per, parts, meta)
