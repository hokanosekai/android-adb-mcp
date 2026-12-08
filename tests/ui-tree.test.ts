import { describe, expect, test } from 'bun:test';
import { getUiTree, parseUiHierarchy, projectUiXml, projectUiXmlBounded } from '../src/core/ui-tree.ts';

describe('Android UI tree projection', () => {
  test('projects useful attributes, strips package prefixes, merges empty wrappers and never returns XML', () => {
    const xml = '<hierarchy><node class="android.widget.FrameLayout" bounds="[0,0][100,100]"><node class="android.view.View"><node class="android.widget.Button" resource-id="com.example:id/ok" text="Continue" content-desc="Continue" bounds="[1,2][3,4]" clickable="true" focused="false" scrollable="false"/></node></node></hierarchy>';
    const projection = projectUiXml(xml, 8000);
    expect(projection).toBe('FrameLayout bounds=[0,0][100,100]\n  View\n    Button id=ok text="Continue" desc="Continue" bounds=[1,2][3,4] center=(2,3) clickable');
    expect(projection.includes('<node')).toBe(false);
    expect(projection.includes('resource-id="com.example')).toBe(false);
  });

  test('parses structured overlay nodes with pixel bounds, hierarchyPath, and redacts secrets', () => {
    const xml = '<hierarchy><node package="com.example.app" class="android.widget.Button" resource-id="com.example.app:id/btn" text="Bearer abcdefghijklmnopqrstuvwxyz123456" content-desc="Submit" bounds="[10,20][110,80]" clickable="true" enabled="true" focused="true"/><node package="com.other.app" class="android.widget.TextView" text="foreign" bounds="[0,0][10,10]"/></hierarchy>';
    const overlay = parseUiHierarchy(xml, 'com.example.app');
    expect(overlay).toEqual([{
      left: 10,
      top: 20,
      right: 110,
      bottom: 80,
      text: 'Bearer [REDACTED:bearer]',
      contentDesc: 'Submit',
      resourceId: 'btn',
      className: 'Button',
      clickable: true,
      enabled: true,
      focused: true,
      hierarchyPath: 'Button#btn[text="Bearer [REDACTED:bearer]"]',
    }]);
    expect(overlay[0]?.hierarchyPath).not.toContain('abcdefghijklmnopqrstuvwxyz');
  });

  test('populates nested hierarchyPath and skips redundant plain View wrappers when depth exceeds 8', () => {
    const xml = [
      '<hierarchy>',
      '<node package="com.example.app" class="android.widget.FrameLayout" resource-id="android:id/content" bounds="[0,0][1080,2400]">',
      '<node package="com.example.app" class="android.view.View" bounds="[0,0][1080,2400]">',
      '<node package="com.example.app" class="android.view.View" bounds="[0,0][1080,2400]">',
      '<node package="com.example.app" class="android.view.View" bounds="[0,0][1080,2400]">',
      '<node package="com.example.app" class="android.widget.HorizontalScrollView" bounds="[0,100][1080,300]">',
      '<node package="com.example.app" class="android.view.View" bounds="[0,100][1080,300]">',
      '<node package="com.example.app" class="android.view.View" bounds="[0,100][1080,300]">',
      '<node package="com.example.app" class="android.view.View" clickable="true" bounds="[20,120][220,200]">',
      '<node package="com.example.app" class="android.widget.TextView" text="Home" bounds="[40,130][200,190]"/>',
      '</node></node></node></node></node></node></node></node>',
      '</hierarchy>',
    ].join('');
    const overlay = parseUiHierarchy(xml, 'com.example.app');
    const leaf = overlay.at(-1)!;
    expect(leaf.text).toBe('Home');
    expect(leaf.hierarchyPath).toBe(
      'FrameLayout#content > HorizontalScrollView > View[clickable] > TextView[text="Home"]',
    );
  });

  test('refuses to capture when the requested package is not in the focused window', async () => {
    const calls: string[][] = [];
    const result = await getUiTree('device-1', 'com.example.app', 8000, async (argv) => {
      calls.push(argv);
      return { ok: true, stdout: 'mDreamingLockscreen=false\nmCurrentFocus=Window{abc u0 com.android.launcher3/.Launcher}', stderr: '', exitCode: 0 };
    });
    expect(result).toEqual({ ok: false, message: 'App com.example.app is not in the foreground (focused: com.android.launcher3); no UI capture was returned.' });
    expect(calls).toEqual([['shell', 'dumpsys', 'window']]);
  });

  test('projects only nodes whose package matches the requested foreground app', async () => {
    const xml = '<hierarchy><node package="com.example.app" class="android.widget.FrameLayout" bounds="[0,0][100,100]"><node package="com.other.app" class="android.widget.TextView" text="private other app" bounds="[0,0][1,1]"/><node package="com.example.app" class="android.widget.Button" text="Continue" bounds="[1,2][3,4]" clickable="true"/></node></hierarchy>';
    const result = await getUiTree('device-1', 'com.example.app', 8000, async (argv) => argv[0] === 'shell'
      ? { ok: true, stdout: 'mDreamingLockscreen=false\nmCurrentFocus=Window{abc u0 com.example.app/.MainActivity}', stderr: '', exitCode: 0 }
      : { ok: true, stdout: xml, stderr: '', exitCode: 0 });
    expect(result).toEqual({ ok: true, serial: 'device-1', package: 'com.example.app', tree: 'FrameLayout bounds=[0,0][100,100]\n  Button text="Continue" bounds=[1,2][3,4] center=(2,3) clickable', partial: false });
    expect(JSON.stringify(result).includes('private other app')).toBe(false);
  });

  test('returns a lock screen message after the quick state check without capturing XML', async () => {
    const calls: Array<{ argv: string[]; timeout: number }> = [];
    const result = await getUiTree('device-1', 'com.example.app', 8000, async (argv, timeout) => {
      calls.push({ argv, timeout });
      return { ok: true, stdout: 'mDreamingLockscreen=true', stderr: '', exitCode: 0 };
    });
    expect(result).toEqual({ ok: false, message: 'Android screen is locked; unlock it to inspect the UI.' });
    expect(calls).toEqual([{ argv: ['shell', 'dumpsys', 'window'], timeout: 3000 }]);
  });

  test('uses exec-out with a five-second bound, detects FLAG_SECURE and caps redacted projection', async () => {
    const calls: Array<{ argv: string[]; timeout: number }> = [];
    const secure = await getUiTree('device-1', 'com.example.app', 8000, async (argv, timeout) => {
      calls.push({ argv, timeout });
      return argv[0] === 'shell'
        ? { ok: true, stdout: 'mDreamingLockscreen=false\nmCurrentFocus=Window{abc u0 com.example.app/.MainActivity}', stderr: '', exitCode: 0 }
        : { ok: false, stdout: '', stderr: 'FLAG_SECURE prevents capture', exitCode: 1 };
    });
    expect(calls[1]).toEqual({ argv: ['exec-out', 'uiautomator', 'dump', '/dev/tty'], timeout: 5000 });
    expect(secure.ok).toBe(false);
    if (!secure.ok) expect(secure.message.includes('FLAG_SECURE')).toBe(true);
    const projection = projectUiXml('<hierarchy><node class="android.widget.TextView" text="Bearer abcdefghijklmnopqrstuvwxyz123456" bounds="[0,0][1,1]"/></hierarchy>', 24);
    expect(projection.length).toBeLessThanOrEqual(24);
    expect(projection.includes('abcdefghijklmnopqrstuvwxyz')).toBe(false);
  });

  test('stops projection once the character budget is reached and marks the result partial', () => {
    const xml = `<hierarchy>${'<node class="android.widget.TextView" text="row"/>'.repeat(10000)}</hierarchy>`;
    const result = projectUiXmlBounded(xml, 48);
    expect(result.tree.length).toBeLessThanOrEqual(48);
    expect(result.truncated).toBe(true);
    expect(result.tree.includes('<node')).toBe(false);
  });

  test('bounds deeply nested traversal instead of building a full node tree', () => {
    const xml = `<hierarchy>${'<node class="android.view.View">'.repeat(2000)}${'</node>'.repeat(2000)}</hierarchy>`;
    const result = projectUiXmlBounded(xml, 64);
    expect(result.tree.length).toBeLessThanOrEqual(64);
    expect(result.truncated).toBe(true);
  });
});
