// The arithmetic behind the generative AI tools.
import test from "node:test";
import assert from "node:assert/strict";
import {
  breakdown,
  hiddenQueryMinimum,
  isSectionLink,
  makeSplit,
  marketDirection,
  pageVerdict,
  pct,
  roundToSum,
} from "../dist/genai/split.js";

const counts = (clicks, impressions) => ({ clicks, impressions });
const sumLines = (b) => Object.values(b.lines).reduce((s, v) => s + v, 0);

test("makeSplit subtracts AI from overall and never goes negative", () => {
  const s = makeSplit(counts(20135, 1860454), counts(3065, 214956));
  assert.deepEqual(s.outside_ai, { clicks: 17070, impressions: 1645498, ctr_pct: 1.04 });
  assert.equal(s.inside_ai.ctr_pct, 1.43);
  assert.equal(s.ai_share_of_clicks_pct, 15.22);
  assert.equal(s.ai_share_of_impressions_pct, 11.55);
  const odd = makeSplit(counts(5, 100), counts(9, 400));
  assert.deepEqual([odd.outside_ai.clicks, odd.outside_ai.impressions], [0, 0]);
  assert.equal(pct(1, 0), 0);
});

test("roundToSum keeps the total, for gains, losses and mixed signs", () => {
  for (const [values, total] of [
    [[-43.2, -116.9, 69.5, -9.4], -100],
    [[0.5, 0.5], 1],
    [[-0.5, -0.5], -1],
    [[3.3, 3.3, 3.4], 10],
    [[0, 0, 0, 0], 0],
    [[-166.6, 12.4, -210.3, -7.5], -372],
  ]) {
    const out = roundToSum(values, total);
    assert.equal(out.reduce((s, v) => s + v, 0), total, `${values} -> ${out}`);
    out.forEach((v, i) => assert.ok(Math.abs(v - values[i]) <= 1, `${v} strays from ${values[i]}`));
  }
});

test("breakdown reproduces a real page where the AI share doubled", () => {
  const b = breakdown(
    { all: counts(750, 18665), ai: counts(48, 3502) },
    { all: counts(650, 17589), ai: counts(85, 6886) }
  );
  assert.equal(b.change, -100);
  // 3,586 appearances moved inside AI answers. Outside, in the first period, they were clicked
  // 4.63% of the time. Inside, in the second, 1.23%. That is the 122.
  assert.deepEqual(b.lines, {
    appearances: -43,
    more_or_fewer_inside_ai_answers: -122,
    click_rate_outside_ai_answers: 69,
    click_rate_inside_ai_answers: -4,
  });
  assert.equal(sumLines(b), -100);
  assert.equal(b.verdict, "mostly_share_inside_ai");
  assert.deepEqual(b.ai_answers_range, [-122, -53]);
  assert.equal(b.inputs.prior.ai_share_of_impressions_pct, 18.76);
  assert.equal(b.inputs.current.ai_share_of_impressions_pct, 39.15);
  assert.equal(
    b.verdict_text,
    "Mostly the share inside AI answers. It went from 18.76% to 39.15% of appearances, which is worth between -122 and -53 clicks against a total change of -100."
  );
});

test("breakdown says the share is not it, and that AI is not ruled out, when the click rate outside AI fell", () => {
  const b = breakdown(
    { all: counts(650, 17589), ai: counts(85, 6886) },
    { all: counts(278, 13061), ai: counts(52, 4805) }
  );
  assert.equal(sumLines(b), -372);
  assert.equal(b.verdict, "not_share_inside_ai");
  assert.deepEqual(Object.values(b.lines), [-167, 4, -202, -7]);
  assert.equal(b.ai_answers_range, null, "a two point share move gets no range");
  // The AI line pulls the other way here, so none of the loss is the share inside AI answers.
  assert.match(b.verdict_text, /^None of this is the share inside AI answers\. It went from 39\.15% to 36\.79% of appearances, which is worth \+4 clicks of the -372 total\./);
  assert.match(b.verdict_text, /The largest line pulling the same way is that your click rate outside AI answers fell \(202 clicks\)\./);
  // Google counts an AI answer only when it links to the page, so the verdict must never read as "not AI".
  assert.match(b.verdict_text, /Google counts an AI answer only when it links to you\. .*so this does not rule AI answers out\.$/);
  assert.doesNotMatch(b.verdict_text, /Not AI answers/);
});

test("breakdown warns that AI answers are not ruled out only where an unlinked one could hide", () => {
  const warning = /does not rule AI answers out/;
  // A loss on appearances: an AI Mode answer that leaves the page out records nothing, so it could be there.
  const fewer = breakdown({ all: counts(400, 10000), ai: counts(20, 1000) }, { all: counts(250, 6000), ai: counts(12, 600) });
  assert.equal(fewer.verdict, "not_share_inside_ai");
  assert.ok(fewer.lines.appearances < 0 && fewer.lines.click_rate_outside_ai_answers >= 0);
  assert.match(fewer.verdict_text, warning);
  // A loss only on the click rate inside AI answers: the page's own AI links were clicked less. No warning.
  const inside = breakdown({ all: counts(400, 10000), ai: counts(200, 5000) }, { all: counts(300, 10000), ai: counts(100, 5000) });
  assert.deepEqual(inside.lines, { appearances: 0, more_or_fewer_inside_ai_answers: 0, click_rate_outside_ai_answers: 0, click_rate_inside_ai_answers: -100 });
  assert.match(inside.verdict_text, /^None of this is the share inside AI answers\./);
  assert.doesNotMatch(inside.verdict_text, warning);
  // A gain never carries it, and neither does a loss the share inside AI answers explains.
  const gain = breakdown({ all: counts(250, 6000), ai: counts(12, 600) }, { all: counts(400, 10000), ai: counts(20, 1000) });
  assert.ok(gain.change > 0);
  assert.doesNotMatch(gain.verdict_text, warning);
  const mostly = breakdown({ all: counts(750, 18665), ai: counts(48, 3502) }, { all: counts(650, 17589), ai: counts(85, 6886) });
  assert.doesNotMatch(mostly.verdict_text, warning);
});

test("breakdown keeps a two click AI line out of the verdict", () => {
  // The AI line is -2 of -10, which is 20% and used to read as "partly AI".
  const b = breakdown({ all: counts(40, 2000), ai: counts(2, 200) }, { all: counts(30, 2000), ai: counts(4, 380) });
  assert.equal(b.change, -10);
  assert.equal(b.lines.more_or_fewer_inside_ai_answers, -2);
  assert.equal(b.verdict, "not_share_inside_ai");
  assert.match(b.verdict_text, /^Little of this is the share inside AI answers\. /);
  // Five clicks or more on the AI line and 15% of the change still reads as partly.
  const partly = breakdown({ all: counts(400, 20000), ai: counts(20, 2000) }, { all: counts(300, 20000), ai: counts(38, 3800) });
  assert.ok(partly.lines.more_or_fewer_inside_ai_answers <= -5);
  assert.equal(partly.verdict, "partly_share_inside_ai");
});

test("breakdown adds up exactly for any pair of periods, and each line matches its formula", () => {
  // A fixed pseudo random sequence (mulberry32), so a failure can be reproduced.
  let state = 20261215;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const next = (max) => Math.floor(random() * (max + 1));
  const period = () => {
    const impressions = next(3) === 0 ? 0 : next(50000);
    const aiImpressions = next(3) === 0 ? 0 : next(impressions);
    const clicks = next(Math.floor(impressions / 4));
    const aiClicks = Math.min(next(Math.floor(aiImpressions / 3)), clicks);
    return { all: counts(clicks, impressions), ai: counts(aiClicks, aiImpressions) };
  };
  // Counts that do not fit the model: clicks with no impressions, AI above overall, anything goes.
  const odd = () => ({ all: counts(next(400), next(3) === 0 ? 0 : next(2000)), ai: counts(next(400), next(3) === 0 ? 0 : next(2000)) });
  let fits = 0;
  for (let i = 0; i < 4000; i++) {
    const messy = i % 2 === 1;
    const a = messy ? odd() : period(), b = messy ? odd() : period();
    const out = breakdown(a, b);
    const where = JSON.stringify({ a, b, lines: out.lines });
    assert.equal(out.change, b.all.clicks - a.all.clicks);
    assert.equal(sumLines(out), out.change, where);
    for (const v of Object.values(out.lines)) assert.ok(Number.isInteger(v), where);
    if (out.ai_answers_range) assert.ok(out.ai_answers_range[0] <= out.ai_answers_range[1]);
    assert.ok(typeof out.verdict_text === "string" && !/NaN|Infinity|undefined/.test(out.verdict_text), where);

    // Where the counts fit the model (no side has more clicks than impressions), each line is its formula to within rounding.
    const [I1, I2, Ia1, Ia2] = [a.all.impressions, b.all.impressions, a.ai.impressions, b.ai.impressions];
    const [Cn1, Cn2] = [a.all.clicks - a.ai.clicks, b.all.clicks - b.ai.clicks];
    if (messy || Math.min(I1, I2) === 0 || Cn1 > I1 - Ia1 || Cn2 > I2 - Ia2) continue;
    fits++;
    const rate = (clicks, impressions) => (impressions > 0 ? clicks / impressions : 0);
    const s1 = Ia1 / I1, s2 = Ia2 / I2;
    const ca1 = rate(a.ai.clicks, Ia1), ca2 = rate(b.ai.clicks, Ia2);
    const cn1 = rate(Cn1, I1 - Ia1), cn2 = rate(Cn2, I2 - Ia2);
    const shared = Math.min(I1, I2), moved = shared * (s2 - s1);
    const formula = {
      // Extra appearances at what one earns now, missing ones at what one earned before.
      appearances: I2 >= I1 ? (I2 - I1) * (b.all.clicks / I2) : (I2 - I1) * (a.all.clicks / I1),
      // Movers: what they earn where they are now, less what they earned where they were.
      more_or_fewer_inside_ai_answers: moved >= 0 ? moved * (ca2 - cn1) : moved * (ca1 - cn2),
      // Stayers on each side, times the change in that side's click rate.
      click_rate_outside_ai_answers: shared * (1 - Math.max(s1, s2)) * (cn2 - cn1),
      click_rate_inside_ai_answers: shared * Math.min(s1, s2) * (ca2 - ca1),
    };
    for (const k of Object.keys(formula)) assert.ok(Math.abs(out.lines[k] - formula[k]) <= 1, `${k}: ${out.lines[k]} against ${formula[k]} ${where}`);
  }
  assert.ok(fits > 500, `only ${fits} pairs fitted the model`);
});

test("breakdown's lines stay in proportion: no line bigger than the clicks, none swung by one click or impression", () => {
  let state = 99;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const next = (max) => Math.floor(random() * (max + 1));
  // Real shapes that broke earlier versions: tiny pages, pages almost always inside AI answers
  // (where Google files more clicks outside than impressions), and pages with a handful of AI impressions.
  const page = () => {
    const impressions = 1 + next(next(4) === 0 ? 300 : 60000);
    const kind = next(3);
    const aiImpressions = kind === 0 ? Math.max(0, impressions - next(Math.min(5, impressions))) : kind === 1 ? next(Math.min(impressions, 30)) : next(impressions);
    const aiClicks = next(Math.floor(aiImpressions / 5));
    const clicks = aiClicks + next(Math.floor((impressions - aiClicks) / 8));
    return { all: counts(clicks, impressions), ai: counts(aiClicks, aiImpressions) };
  };
  const copy = (p) => ({ all: { ...p.all }, ai: { ...p.ai } });
  for (let i = 0; i < 4000; i++) {
    const a = page(), b = page();
    const base = breakdown(a, b);
    const most = Math.max(a.all.clicks, b.all.clicks);
    for (const [k, v] of Object.entries(base.lines)) {
      assert.ok(Math.abs(v) <= most + 2, `${k} is ${v} on a page with at most ${most} clicks ${JSON.stringify({ a, b })}`);
    }
    for (const which of [0, 1]) for (const side of ["all", "ai"]) for (const field of ["clicks", "impressions"]) for (const step of [1, -1]) {
      const pa = copy(a), pb = copy(b);
      const target = which ? pb : pa;
      target[side][field] += step;
      if (target[side][field] < 0) continue;
      const out = breakdown(pa, pb);
      for (const k of Object.keys(base.lines)) {
        assert.ok(Math.abs(out.lines[k] - base.lines[k]) <= 3, `${k} moved from ${base.lines[k]} to ${out.lines[k]} when ${side}.${field} changed by ${step} ${JSON.stringify({ a, b, which })}`);
      }
    }
  }
});

test("breakdown does not let a thin first period swing the AI line", () => {
  // The page enters AI answers. Only the handful of AI impressions it had before varies.
  const now = { all: counts(80, 10000), ai: counts(20, 3000) };
  for (const before of [counts(0, 0), counts(0, 20), counts(1, 20), counts(1, 2), counts(3, 150)]) {
    const b = breakdown({ all: counts(100, 10000), ai: before }, now);
    const where = JSON.stringify({ before, lines: b.lines });
    assert.equal(sumLines(b), -20, where);
    // One stray click on 20 impressions used to move this line from -30 to +119.
    assert.ok(b.lines.more_or_fewer_inside_ai_answers <= -8 && b.lines.more_or_fewer_inside_ai_answers <= 0 && b.lines.more_or_fewer_inside_ai_answers >= -12, where);
    assert.ok(Math.abs(b.lines.click_rate_inside_ai_answers) <= 3, where);
    assert.match(b.verdict, /^(mostly|partly)_share_inside_ai$/, where);
  }
  // The same for a thin base outside AI answers, where almost every appearance was inside them.
  const thinOutside = breakdown({ all: counts(60, 2000), ai: counts(40, 1995) }, { all: counts(45, 2000), ai: counts(20, 1000) });
  assert.equal(sumLines(thinOutside), -15);
  assert.ok(Math.abs(thinOutside.lines.more_or_fewer_inside_ai_answers) <= 10, JSON.stringify(thinOutside.lines));
  // 20 clicks filed outside AI answers on 5 impressions there: no line is called the cause.
  assert.equal(thinOutside.verdict, "counts_do_not_fit");
  assert.match(thinOutside.verdict_text, /^Google filed more clicks outside AI answers than impressions there \(20 clicks on 5 impressions in the first period\)\./);
  // A rate that rests on one or two clicks cannot swing the line either: 49,600 appearances
  // moved inside AI answers here, and the first period's AI clicks (0, 1 or 2 on 400 impressions) do not decide what they are worth.
  const moved = [0, 1, 2].map((k) => breakdown({ all: counts(600, 100000), ai: counts(k, 400) }, { all: counts(500, 100000), ai: counts(250, 50000) }).lines.more_or_fewer_inside_ai_answers);
  assert.deepEqual(moved, [-51, -50, -50]);
});

test("breakdown keeps lines in scale when appearances change many times over", () => {
  // Twenty times the appearances and half the clicks. The extra appearances are valued at what one earns now.
  const grew = breakdown({ all: counts(300, 1000), ai: counts(0, 0) }, { all: counts(150, 20000), ai: counts(0, 0) });
  assert.deepEqual(Object.values(grew.lines), [143, 0, -293, 0]);
  // A page that left AI answers while its appearances grew sevenfold. The AI line used to read +8,856 on 4,705 clicks.
  const left = breakdown({ all: counts(376, 7059), ai: counts(0, 5342) }, { all: counts(4705, 53439), ai: counts(0, 0) });
  assert.deepEqual(Object.values(left.lines), [4084, 470, -225, 0]);
  assert.match(left.verdict_text, /^Little of this is the share inside AI answers\./);
  assert.match(left.verdict_text, /The largest line pulling the same way is that you appeared in more searches \(4084 clicks\)\./);
  // Swapping the two periods gives the same lines with the signs turned round.
  const forward = breakdown({ all: counts(750, 18665), ai: counts(48, 3502) }, { all: counts(650, 17589), ai: counts(85, 6886) });
  const back = breakdown({ all: counts(650, 17589), ai: counts(85, 6886) }, { all: counts(750, 18665), ai: counts(48, 3502) });
  assert.deepEqual(Object.values(back.lines).map((v) => -v), Object.values(forward.lines));
});

test("breakdown does not commit to a verdict that its own range contradicts", () => {
  // The range runs from -124 to 0 on a change of -41: anywhere from none of it to all of it.
  const b = breakdown({ all: counts(215, 43726), ai: counts(28, 19270) }, { all: counts(174, 34812), ai: counts(18, 32812) });
  assert.deepEqual(b.ai_answers_range, [-124, 0]);
  assert.equal(b.verdict, "unclear_share_inside_ai");
  assert.match(b.verdict_text, /^How much of this is the share inside AI answers cannot be pinned down\. .* which is worth between -124 and 0 clicks of the -41 total/);
  // A range of exactly five points of share counts, whatever floating point makes of 0.15 - 0.1.
  for (const [from, to] of [[1000, 1500], [2000, 2500], [9000, 9500], [500, 1000], [5000, 5500]]) {
    const r = breakdown({ all: counts(500, 10000), ai: counts(10, from) }, { all: counts(480, 10000), ai: counts(12, to) });
    if (r.lines.more_or_fewer_inside_ai_answers < 0 && r.lines.click_rate_outside_ai_answers > 0) assert.ok(Array.isArray(r.ai_answers_range), `${from} to ${to}`);
  }
});

test("breakdown words a vanished page and a mixed result plainly", () => {
  const gone = breakdown({ all: counts(40, 2000), ai: counts(10, 500) }, { all: counts(0, 0), ai: counts(0, 0) });
  assert.deepEqual(Object.values(gone.lines), [-40, 0, 0, 0]);
  assert.match(gone.verdict_text, /^There were no appearances at all in the second period, so the whole change is that you appeared in fewer searches \(40 clicks\)\./);
  assert.doesNotMatch(gone.verdict_text, /to 0% of appearances/);
  // A line that pulls against the change is bigger than any that pulls with it. The text does not call a smaller one "the largest".
  const mixed = breakdown({ all: counts(300, 10000), ai: counts(100, 2000) }, { all: counts(200, 20000), ai: counts(0, 4000) });
  assert.deepEqual(Object.values(mixed.lines), [100, 0, -100, -100]);
  assert.match(mixed.verdict_text, /The largest line pulling the same way is that your click rate (outside|inside) AI answers fell \(100 clicks\)\./);
});

test("breakdown keeps its lines honest when Google's counts do not fit the model", () => {
  // Every impression is inside AI answers in both periods, and the clicks that went were filed outside them.
  const quirk = breakdown({ all: counts(30, 400), ai: counts(10, 400) }, { all: counts(12, 400), ai: counts(10, 400) });
  assert.deepEqual(quirk.lines, { appearances: 0, more_or_fewer_inside_ai_answers: 0, click_rate_outside_ai_answers: -18, click_rate_inside_ai_answers: 0 });
  assert.equal(quirk.verdict, "counts_do_not_fit");
  // One impression outside AI answers in the first period used to turn this into "Mostly the share inside AI answers".
  const oneOutside = breakdown({ all: counts(30, 400), ai: counts(10, 399) }, { all: counts(12, 400), ai: counts(10, 400) });
  assert.deepEqual(Object.values(oneOutside.lines), [0, -1, -17, 0]);
  assert.equal(oneOutside.verdict, "counts_do_not_fit");
  // A page with 13,000 clicks that is inside AI answers on all but one impression: one impression used to swing the AI line by 13,000.
  const heavy = (priorImpressions) => breakdown({ all: counts(13124, priorImpressions), ai: counts(1945, 193021) }, { all: counts(15258, 196844), ai: counts(2101, 196843) });
  assert.ok(Math.abs(heavy(193022).lines.more_or_fewer_inside_ai_answers - heavy(193021).lines.more_or_fewer_inside_ai_answers) <= 1);
  assert.equal(heavy(193022).verdict, "counts_do_not_fit");
  // Half a point of share on a page that is 97% inside AI answers is not "mostly" anything.
  assert.equal(breakdown({ all: counts(300, 5000), ai: counts(50, 4850) }, { all: counts(288, 5000), ai: counts(50, 4875) }).verdict, "counts_do_not_fit");
  // A few clicks over on a side that hardly matters to the change does not stop a verdict.
  const trivial = breakdown({ all: counts(5003, 100000), ai: counts(5000, 99998) }, { all: counts(4003, 100000), ai: counts(4000, 99998) });
  assert.equal(trivial.verdict, "not_share_inside_ai");
  assert.match(trivial.verdict_text, /your click rate inside AI answers fell \(1000 clicks\)/);
  // AI above overall is held at overall. Impressions did not change, so appearances cannot be a line.
  const above = breakdown({ all: counts(100, 1000), ai: counts(50, 1500) }, { all: counts(80, 1000), ai: counts(40, 500) });
  assert.equal(above.lines.appearances, 0);
  assert.equal(sumLines(above), -20);
});

test("breakdown does not name a cause when a small net change hides large lines", () => {
  const prior = { all: counts(5000, 100000), ai: counts(100, 10000) };
  const down = breakdown(prior, { all: counts(4990, 125000), ai: counts(450, 45000) });
  const up = breakdown(prior, { all: counts(5010, 125000), ai: counts(450, 45000) });
  // The AI line is about -1,444 either way. Ten clicks of net change must not flip the verdict.
  assert.ok(down.lines.more_or_fewer_inside_ai_answers < -1000 && up.lines.more_or_fewer_inside_ai_answers < -1000);
  assert.equal(down.verdict, "lines_cancel_out");
  assert.equal(up.verdict, "lines_cancel_out");
  assert.match(down.verdict_text, /^Clicks changed by only -10, the net of larger lines that pull against each other\. /);
  assert.match(down.verdict_text, /the share of your appearances inside AI answers moved against you \(\d+ clicks\)/);
  assert.match(down.verdict_text, /which is worth -\d+ clicks\.$/);
  const flat = breakdown(prior, { all: counts(5000, 125000), ai: counts(450, 45000) });
  assert.equal(flat.verdict, "lines_cancel_out");
  assert.match(flat.verdict_text, /^Clicks did not change, the net of larger lines/);
});

test("breakdown gives the AI line as a range only when the counting rule points that way", () => {
  // Share falls from 50% to 10% and the click rate outside AI answers rises. The counting rule
  // pushes that rate down when the share falls, so the two lines are not netted.
  const b = breakdown({ all: counts(600, 10000), ai: counts(500, 5000) }, { all: counts(370, 10000), ai: counts(100, 1000) });
  assert.ok(b.lines.more_or_fewer_inside_ai_answers < 0 && b.lines.click_rate_outside_ai_answers > 0);
  assert.equal(b.ai_answers_range, null);
  // Share falls and the outside rate falls with it, against a positive AI line: that is the rule at work.
  const mirrored = breakdown({ all: counts(650, 17589), ai: counts(85, 6886) }, { all: counts(750, 18665), ai: counts(48, 3502) });
  assert.ok(mirrored.lines.more_or_fewer_inside_ai_answers > 0 && mirrored.lines.click_rate_outside_ai_answers < 0);
  assert.ok(Array.isArray(mirrored.ai_answers_range));
});

test("breakdown says so when a page was never inside AI answers", () => {
  const b = breakdown({ all: counts(400, 10000), ai: counts(0, 0) }, { all: counts(300, 10000), ai: counts(0, 0) });
  assert.equal(b.verdict, "no_ai_appearances");
  assert.match(b.verdict_text, /^Google recorded no appearances inside AI answers in either period, so the AI line is zero\. /);
  // The loss is on the click rate outside AI answers, where an unlinked AI answer would hide.
  assert.match(b.verdict_text, /does not rule AI answers out/);
});

test("roundToSum cannot loop on values that do not add up", () => {
  const started = Date.now();
  // The surplus goes on the largest value in one step, and the others keep their own rounding.
  assert.deepEqual(roundToSum([1e15, 0, 0, 0], 0), [0, 0, 0, 0]);
  assert.deepEqual(roundToSum([3.2, -1.7, 0.4], 500), [502, -2, 0]);
  assert.deepEqual(roundToSum([3.2, -1.7, 0.4], -500), [-498, -2, 0]);
  assert.deepEqual(roundToSum([], 5), []);
  assert.ok(Date.now() - started < 200);
});

test("breakdown handles a page that is new, gone, or new to AI answers", () => {
  const none = { all: counts(0, 0), ai: counts(0, 0) };
  const fresh = breakdown(none, { all: counts(40, 2000), ai: counts(10, 500) });
  assert.deepEqual(fresh.lines, { appearances: 40, more_or_fewer_inside_ai_answers: 0, click_rate_outside_ai_answers: 0, click_rate_inside_ai_answers: 0 });
  const gone = breakdown({ all: counts(40, 2000), ai: counts(10, 500) }, none);
  assert.equal(gone.lines.appearances, -40);
  assert.equal(sumLines(gone), -40);
  // No AI impressions before: the whole effect of entering AI answers sits on the mix line.
  const entered = breakdown(
    { all: counts(500, 10000), ai: counts(0, 0) },
    { all: counts(340, 10000), ai: counts(40, 4000) }
  );
  assert.equal(sumLines(entered), -160);
  assert.equal(entered.lines.click_rate_inside_ai_answers, 0);
  assert.equal(entered.lines.more_or_fewer_inside_ai_answers, -160);
  assert.equal(entered.verdict, "mostly_share_inside_ai");
  assert.equal(breakdown(none, none).verdict, "no_change");
});

test("breakdown gives no verdict on a handful of clicks", () => {
  const b = breakdown({ all: counts(12, 900), ai: counts(2, 100) }, { all: counts(7, 800), ai: counts(1, 300) });
  assert.equal(b.verdict, "too_small_to_read");
  assert.equal(sumLines(b), -5);
  assert.equal(b.verdict_text, "A change of -5 clicks is too small to split with any confidence.");
  // A page that is new has nothing in the first period to compare against, and the text says that.
  const fresh = breakdown({ all: counts(0, 0), ai: counts(0, 0) }, { all: counts(40, 2000), ai: counts(10, 500) });
  assert.equal(fresh.verdict, "too_small_to_read");
  assert.equal(fresh.verdict_text, "The first period has 0 impressions, which is too few to split a change of +40 clicks against.");
});

test("pageVerdict sorts pages into the seven answers", () => {
  assert.equal(pageVerdict(counts(100, 5000), counts(0, 0)), "not_in_ai_answers");
  assert.equal(pageVerdict(counts(100, 5000), counts(3, 150)), "too_little_ai_data");
  // 1.59% inside against 0.40% outside.
  assert.equal(pageVerdict(counts(2290, 417329), counts(824, 51710)), "earns_from_ai");
  // 1.50% inside against 5.36% outside.
  assert.equal(pageVerdict(counts(5857, 131336), counts(459, 30637)), "loses_when_ai_shows_it");
  // No clicks from 600 AI impressions, where the page's 1.67% elsewhere would have earned 10.
  assert.equal(pageVerdict(counts(40, 3000), counts(0, 600)), "shown_never_clicked");
  // 0.08% inside, 0.02% outside: nobody clicks either way.
  assert.equal(pageVerdict(counts(44, 186657), counts(12, 15724)), "hardly_clicked_anywhere");
  assert.equal(pageVerdict(counts(18, 60834), counts(0, 771)), "hardly_clicked_anywhere");
  assert.equal(pageVerdict(counts(300, 20000), counts(60, 4000)), "about_the_same");
  // Almost every impression is inside AI answers: nothing to compare against.
  assert.equal(pageVerdict(counts(30, 1000), counts(28, 950)), "too_little_ai_data");
});

test("pageVerdict does not let one or two clicks decide", () => {
  // One click inside AI answers and none outside used to read as "earns from AI".
  assert.equal(pageVerdict(counts(1, 400), counts(1, 200)), "too_little_ai_data");
  // One click inside against two outside used to read as "loses when AI shows it".
  assert.equal(pageVerdict(counts(3, 400), counts(1, 200)), "too_little_ai_data");
  // No clicks anywhere and almost nothing outside AI answers: nothing says the page "is clicked elsewhere".
  assert.equal(pageVerdict(counts(0, 250), counts(0, 220)), "too_little_ai_data");
  // A real page: no clicks from 489 AI impressions, where its 0.53% elsewhere would have earned 2.6. Too thin to call.
  assert.equal(pageVerdict(counts(5, 1439), counts(0, 489)), "too_little_ai_data");
  // The gap has to be worth three clicks, in either direction.
  assert.equal(pageVerdict(counts(13, 1200), counts(7, 400)), "earns_from_ai"); // 7 against 3 expected
  assert.equal(pageVerdict(counts(11, 1200), counts(5, 400)), "too_little_ai_data"); // 5 against 3 expected
  assert.equal(pageVerdict(counts(42, 1200), counts(2, 400)), "loses_when_ai_shows_it"); // 2 against 20 expected
  // Exactly one and a half times, and a gap of exactly three clicks, both count.
  assert.equal(pageVerdict(counts(365, 4077), counts(285, 2869)), "earns_from_ai");
  assert.equal(pageVerdict(counts(27, 1188), counts(9, 297)), "earns_from_ai");
  // 4,500 clicks filed outside AI answers on 200 impressions is Google's counting rule, not a click rate to lose against.
  assert.equal(pageVerdict(counts(5000, 100000), counts(500, 99800)), "too_little_ai_data");
});

test("hiddenQueryMinimum, isSectionLink and marketDirection", () => {
  assert.deepEqual(hiddenQueryMinimum(12860, 3847), { ai_impressions: 9013, pct_of_ai_impressions: 70.09 });
  assert.deepEqual(hiddenQueryMinimum(500, 9000), { ai_impressions: 0, pct_of_ai_impressions: 0 });
  assert.equal(isSectionLink("https://example.com/post/#setup"), true);
  assert.equal(isSectionLink("https://example.com/post/"), false);
  const stretch = (impressions, aiImpressions) => ({ all: counts(0, impressions), ai: counts(0, aiImpressions) });
  assert.equal(marketDirection(stretch(13000, 60), stretch(6500, 1614)), "on");
  assert.equal(marketDirection(stretch(5000, 900), stretch(5000, 10)), "off");
  assert.equal(marketDirection(stretch(5000, 60), stretch(1000, 58)), null, "under 100 AI impressions is too thin");
  assert.equal(marketDirection(stretch(200, 0), stretch(5000, 900)), null, "too few impressions in the earlier stretch");
  assert.equal(marketDirection(stretch(5000, 500), stretch(5000, 900)), null);
});
