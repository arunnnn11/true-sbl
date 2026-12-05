/* True SBL: built-in libraries. Exercises, SBL routines, Indian food quick-add table. */
(function (root) {
  'use strict';

  // sbl: true marks the Science-Based Lifting set: stable machine/cable movements,
  // loaded in the lengthened (stretched) position, trained 4-8 reps at 0-2 reps in reserve.
  const EXERCISES = [
    // Chest
    { id: 'machine-chest-press', name: 'Machine Chest Press', muscle: 'Chest', equip: 'Machine', sbl: true, cue: 'Seat so handles line up with mid-chest. Deep stretch, explode up.' },
    { id: 'incline-smith-press', name: 'Incline Smith Press', muscle: 'Chest', equip: 'Smith machine', sbl: true, cue: '30 degree bench. Touch upper chest, no bounce.' },
    { id: 'cable-fly-low-high', name: 'Cable Fly (low to high)', muscle: 'Chest', equip: 'Cable', sbl: true, cue: 'Let the cables pull you into a full stretch every rep.' },
    { id: 'pec-deck', name: 'Pec Deck', muscle: 'Chest', equip: 'Machine', sbl: true, cue: 'Big stretch at the back, squeeze in front.' },
    { id: 'weighted-dip', name: 'Weighted Dip', muscle: 'Chest', equip: 'Bodyweight', sbl: true, cue: 'Lean forward, sink deep, control the bottom.' },
    { id: 'deficit-pushup', name: 'Deficit Push-up', muscle: 'Chest', equip: 'Bodyweight', sbl: true, cue: 'Hands on plates, chest below hand level.' },
    { id: 'barbell-bench', name: 'Barbell Bench Press', muscle: 'Chest', equip: 'Barbell', sbl: false, cue: 'The rank lift. Shoulder blades pinned, touch the lower chest, drive. What do you bench?' },
    { id: 'paused-bench', name: 'Paused Bench Press', muscle: 'Chest', equip: 'Barbell', sbl: false, cue: 'One second dead stop on the chest. Counts for your bench rank.' },
    { id: 'db-incline-press', name: 'Incline Dumbbell Press', muscle: 'Chest', equip: 'Dumbbell', sbl: false, cue: 'Deep stretch at the bottom.' },
    // Back
    { id: 'lat-pulldown', name: 'Lat Pulldown', muscle: 'Back', equip: 'Cable', sbl: true, cue: 'Full hang at the top, elbows to hips.' },
    { id: 'single-arm-pulldown', name: 'Single-arm Lat Pulldown', muscle: 'Back', equip: 'Cable', sbl: true, cue: 'Reach high for the stretch, drive the elbow down.' },
    { id: 'chest-supported-tbar', name: 'Chest-supported T-Bar Row', muscle: 'Back', equip: 'Machine', sbl: true, cue: 'Chest glued to the pad, full reach at the bottom.' },
    { id: 'seated-cable-row', name: 'Seated Cable Row (close grip)', muscle: 'Back', equip: 'Cable', sbl: true, cue: 'Let the shoulders travel forward, then row to the belly.' },
    { id: 'lat-pullover', name: 'Lat Pullover (cable or machine)', muscle: 'Back', equip: 'Cable', sbl: true, cue: 'Arms nearly straight, stretch overhead.' },
    { id: 'kelso-shrug', name: 'Kelso Shrug', muscle: 'Back', equip: 'Machine', sbl: true, cue: 'Chest supported, pinch the shoulder blades.' },
    { id: 'pull-up', name: 'Pull-up', muscle: 'Back', equip: 'Bodyweight', sbl: true, cue: 'Dead hang each rep, chin over bar.' },
    { id: 'barbell-row', name: 'Barbell Row', muscle: 'Back', equip: 'Barbell', sbl: false, cue: 'Flat back, row to the belly.' },
    { id: 'deadlift', name: 'Deadlift', muscle: 'Back', equip: 'Barbell', sbl: false, cue: 'Brace hard, push the floor away.' },
    // Shoulders
    { id: 'cable-lateral-raise', name: 'Cable Lateral Raise (behind back)', muscle: 'Shoulders', equip: 'Cable', sbl: true, cue: 'Cable behind you for tension at the bottom. Width maxxing.' },
    { id: 'machine-lateral-raise', name: 'Machine Lateral Raise', muscle: 'Shoulders', equip: 'Machine', sbl: true, cue: 'Lead with the elbows, no shrug.' },
    { id: 'lean-away-lateral', name: 'Lean-away DB Lateral Raise', muscle: 'Shoulders', equip: 'Dumbbell', sbl: true, cue: 'Hold a post, lean out, start from the stretch.' },
    { id: 'reverse-pec-deck', name: 'Reverse Pec Deck (rear delts)', muscle: 'Shoulders', equip: 'Machine', sbl: true, cue: 'Sweep wide, arms long.' },
    { id: 'machine-shoulder-press', name: 'Machine Shoulder Press', muscle: 'Shoulders', equip: 'Machine', sbl: true, cue: 'Handles to chin level, press to lockout.' },
    { id: 'ohp', name: 'Overhead Press', muscle: 'Shoulders', equip: 'Barbell', sbl: false, cue: 'Glutes tight, bar over mid-foot.' },
    // Arms
    { id: 'bayesian-curl', name: 'Bayesian Cable Curl', muscle: 'Biceps', equip: 'Cable', sbl: true, cue: 'Face away from the stack, arm behind the body.' },
    { id: 'preacher-curl', name: 'Preacher Curl', muscle: 'Biceps', equip: 'Machine', sbl: true, cue: 'Full extension at the bottom, no half reps.' },
    { id: 'incline-db-curl', name: 'Incline Dumbbell Curl', muscle: 'Biceps', equip: 'Dumbbell', sbl: true, cue: 'Arms hang behind the torso for the stretch.' },
    { id: 'hammer-curl', name: 'Hammer Curl', muscle: 'Biceps', equip: 'Dumbbell', sbl: false, cue: 'Neutral grip, forearm builder.' },
    { id: 'reverse-curl', name: 'Reverse Curl', muscle: 'Forearms', equip: 'Barbell', sbl: true, cue: 'Overhand grip. Forearm aura.' },
    { id: 'overhead-cable-ext', name: 'Overhead Cable Triceps Extension', muscle: 'Triceps', equip: 'Cable', sbl: true, cue: 'Elbows by the ears, deep stretch behind the head.' },
    { id: 'jm-press', name: 'JM Press (Smith)', muscle: 'Triceps', equip: 'Smith machine', sbl: true, cue: 'Bar towards the chin, elbows forward.' },
    { id: 'triceps-pushdown', name: 'Triceps Pushdown', muscle: 'Triceps', equip: 'Cable', sbl: false, cue: 'Elbows pinned, lock out hard.' },
    // Legs
    { id: 'hack-squat', name: 'Hack Squat', muscle: 'Quads', equip: 'Machine', sbl: true, cue: 'Ass to grass, knees forward, slow down.' },
    { id: 'smith-squat', name: 'Smith Squat', muscle: 'Quads', equip: 'Smith machine', sbl: true, cue: 'Feet slightly forward, full depth.' },
    { id: 'leg-press', name: 'Leg Press', muscle: 'Quads', equip: 'Machine', sbl: true, cue: 'Deep without the hips rolling up.' },
    { id: 'bulgarian-split-squat', name: 'Bulgarian Split Squat', muscle: 'Quads', equip: 'Dumbbell', sbl: true, cue: 'Long stride for glutes, short for quads.' },
    { id: 'leg-extension', name: 'Leg Extension', muscle: 'Quads', equip: 'Machine', sbl: true, cue: 'Lean back to stretch the rectus femoris.' },
    { id: 'seated-leg-curl', name: 'Seated Leg Curl', muscle: 'Hamstrings', equip: 'Machine', sbl: true, cue: 'Lean forward over the pad for a bigger stretch.' },
    { id: 'lying-leg-curl', name: 'Lying Leg Curl', muscle: 'Hamstrings', equip: 'Machine', sbl: true, cue: 'Hips down, full range.' },
    { id: 'sldl', name: 'Stiff-Leg Deadlift', muscle: 'Hamstrings', equip: 'Barbell', sbl: true, cue: 'Hips back until the hamstrings scream.' },
    { id: 'rdl', name: 'Romanian Deadlift', muscle: 'Hamstrings', equip: 'Barbell', sbl: true, cue: 'Soft knees, bar close to the legs.' },
    { id: 'hip-thrust', name: 'Hip Thrust', muscle: 'Glutes', equip: 'Barbell', sbl: false, cue: 'Chin tucked, squeeze at the top.' },
    { id: 'hip-adduction', name: 'Hip Adduction Machine', muscle: 'Adductors', equip: 'Machine', sbl: true, cue: 'Open wide for the stretch, control it.' },
    { id: 'standing-calf-raise', name: 'Standing Calf Raise', muscle: 'Calves', equip: 'Machine', sbl: true, cue: 'Pause 2 seconds in the deep stretch.' },
    { id: 'seated-calf-raise', name: 'Seated Calf Raise', muscle: 'Calves', equip: 'Machine', sbl: true, cue: 'Full stretch, no bouncing.' },
    { id: 'back-squat', name: 'Barbell Back Squat', muscle: 'Quads', equip: 'Barbell', sbl: false, cue: 'Brace, break at hips and knees together.' },
    // Core
    { id: 'cable-crunch', name: 'Cable Crunch', muscle: 'Abs', equip: 'Cable', sbl: true, cue: 'Round the spine, ribs to hips.' },
    { id: 'hanging-leg-raise', name: 'Hanging Leg Raise', muscle: 'Abs', equip: 'Bodyweight', sbl: true, cue: 'Curl the pelvis up, no swinging.' },
    { id: 'ab-wheel', name: 'Ab Wheel Rollout', muscle: 'Abs', equip: 'Bodyweight', sbl: false, cue: 'Hollow body, roll as far as you can control.' },
    // Neck (frame maxxing)
    { id: 'neck-flexion', name: 'Neck Flexion (plate or harness)', muscle: 'Neck', equip: 'Plate', sbl: true, cue: 'Slow and light. Thick neck mogs.' },
    { id: 'neck-extension', name: 'Neck Extension (harness)', muscle: 'Neck', equip: 'Plate', sbl: true, cue: 'Controlled range, never jerk.' }
  ];

  const R = (exId, sets, reps, rest) => ({ exId, sets, reps: reps || '4-8', rest: rest || 150 });
  const ROUTINES = [
    { id: 'sbl-bench-day', name: 'SBL Bench Day', note: 'Bench first while fresh, then SBL accessories for chest, triceps and shoulders. This is where ranks are earned.', exercises: [
      R('barbell-bench', 3, '3-6', 180), R('incline-smith-press', 2), R('cable-fly-low-high', 2, '6-10', 90), R('overhead-cable-ext', 2, '6-10', 90), R('cable-lateral-raise', 2, '6-10', 90)
    ] },
    { id: 'sbl-upper-a', name: 'SBL Upper A', note: 'Low volume, high intensity. 0-2 reps in reserve on every work set.', exercises: [
      R('machine-chest-press', 3), R('chest-supported-tbar', 3), R('lat-pulldown', 2), R('cable-lateral-raise', 3, '6-10', 90), R('bayesian-curl', 2, '6-10', 90), R('overhead-cable-ext', 2, '6-10', 90)
    ] },
    { id: 'sbl-lower-a', name: 'SBL Lower A', note: 'Stretch everything. Quads and hamstrings first while you are fresh.', exercises: [
      R('hack-squat', 3, '4-8', 180), R('seated-leg-curl', 3), R('sldl', 2, '5-8', 180), R('leg-extension', 2, '6-10', 90), R('standing-calf-raise', 3, '6-10', 90), R('cable-crunch', 2, '6-10', 90)
    ] },
    { id: 'sbl-upper-b', name: 'SBL Upper B', note: 'Second upper day. Rear delts and neck for the frame.', exercises: [
      R('incline-smith-press', 3), R('single-arm-pulldown', 2), R('seated-cable-row', 2), R('machine-lateral-raise', 3, '6-10', 90), R('reverse-pec-deck', 2, '6-10', 90), R('preacher-curl', 2, '6-10', 90), R('jm-press', 2), R('neck-flexion', 2, '10-15', 60)
    ] },
    { id: 'sbl-lower-b', name: 'SBL Lower B', note: 'Unilateral work and hamstrings from the other angle.', exercises: [
      R('smith-squat', 3, '4-8', 180), R('lying-leg-curl', 3), R('bulgarian-split-squat', 2), R('hip-adduction', 2, '6-10', 90), R('seated-calf-raise', 3, '6-10', 90), R('hanging-leg-raise', 2, '6-12', 90)
    ] },
    { id: 'sbl-full-body', name: 'SBL Full Body (every other day)', note: 'For 3 days a week. Fewer sets per muscle, everything close to failure.', exercises: [
      R('machine-chest-press', 2), R('lat-pulldown', 2), R('hack-squat', 2, '4-8', 180), R('seated-leg-curl', 2), R('cable-lateral-raise', 2, '6-10', 90), R('bayesian-curl', 1, '6-10', 90), R('overhead-cable-ext', 1, '6-10', 90)
    ] }
  ];

  // Indian quick-add foods. Values per serving as described (home-style unless noted). Approximate.
  const F = (id, name, serving, grams, kcal, protein, carbs, fat, fiber) => ({ id, name, serving, grams, kcal, protein, carbs, fat, fiber });
  const FOODS = [
    F('phulka', 'Phulka / roti (no ghee)', '1 medium', 35, 85, 3, 17, 0.5, 2.5),
    F('roti-ghee', 'Roti with ghee', '1 medium', 40, 120, 3, 17, 4.5, 2.5),
    F('paratha', 'Plain paratha', '1', 60, 260, 5, 32, 12, 3),
    F('aloo-paratha', 'Aloo paratha', '1', 110, 290, 6, 40, 12, 3.5),
    F('butter-naan', 'Butter naan (restaurant)', '1', 90, 310, 8, 45, 11, 2),
    F('rice', 'Steamed rice', '1 katori (150 g)', 150, 195, 4, 43, 0.4, 0.6),
    F('jeera-rice', 'Jeera rice', '1 katori (150 g)', 150, 240, 4, 42, 6, 1),
    F('veg-biryani', 'Veg biryani', '1 plate (250 g)', 250, 400, 9, 60, 14, 4),
    F('chicken-biryani', 'Chicken biryani', '1 plate (300 g)', 300, 550, 28, 62, 20, 3),
    F('dal-tadka', 'Dal tadka', '1 katori (150 g)', 150, 170, 8, 20, 6, 4),
    F('dal-makhani', 'Dal makhani', '1 katori (150 g)', 150, 280, 10, 24, 16, 6),
    F('rajma', 'Rajma', '1 katori (150 g)', 150, 210, 9, 27, 7, 7),
    F('chole', 'Chole', '1 katori (150 g)', 150, 240, 9, 30, 9, 8),
    F('sambar', 'Sambar', '1 katori (150 g)', 150, 130, 6, 18, 4, 4),
    F('paneer-butter-masala', 'Paneer butter masala', '1 katori (150 g)', 150, 380, 14, 12, 31, 2),
    F('palak-paneer', 'Palak paneer', '1 katori (150 g)', 150, 260, 12, 9, 20, 3),
    F('butter-chicken', 'Butter chicken', '1 katori (150 g)', 150, 330, 22, 9, 23, 1),
    F('chicken-curry', 'Chicken curry (home)', '1 katori (150 g)', 150, 240, 22, 6, 14, 1),
    F('fish-curry', 'Fish curry', '1 katori (150 g)', 150, 220, 20, 6, 13, 1),
    F('aloo-sabzi', 'Aloo sabzi (dry)', '1 katori (120 g)', 120, 160, 2.5, 20, 8, 2.5),
    F('bhindi', 'Bhindi fry', '1 katori (100 g)', 100, 140, 2.5, 10, 10, 3.5),
    F('mix-veg', 'Mixed veg curry', '1 katori (150 g)', 150, 150, 4, 14, 9, 4),
    F('dahi', 'Dahi / curd (whole milk)', '1 katori (150 g)', 150, 90, 5, 7, 5, 0),
    F('raita', 'Raita', '1 katori (150 g)', 150, 100, 5, 8, 5, 1),
    F('idli', 'Idli', '1 piece', 40, 58, 2, 12, 0.2, 0.5),
    F('plain-dosa', 'Plain dosa', '1', 100, 165, 4, 27, 4.5, 1),
    F('masala-dosa', 'Masala dosa', '1', 200, 380, 7, 50, 17, 4),
    F('medu-vada', 'Medu vada', '1', 50, 140, 4, 14, 8, 1.5),
    F('coconut-chutney', 'Coconut chutney', '2 tbsp (30 g)', 30, 70, 1, 3, 6, 1.5),
    F('upma', 'Upma', '1 bowl (200 g)', 200, 250, 6, 38, 8, 3),
    F('poha', 'Poha', '1 plate (200 g)', 200, 270, 5, 45, 8, 2),
    F('khichdi', 'Khichdi', '1 bowl (250 g)', 250, 300, 11, 50, 6, 5),
    F('curd-rice', 'Curd rice', '1 bowl (250 g)', 250, 330, 9, 52, 9, 1),
    F('pav-bhaji', 'Pav bhaji', '2 pav + bhaji', 350, 600, 14, 80, 25, 8),
    F('vada-pav', 'Vada pav', '1', 150, 300, 7, 42, 12, 3),
    F('samosa', 'Samosa', '1 large', 100, 260, 4, 30, 14, 2.5),
    F('pani-puri', 'Pani puri', '6 pieces', 120, 200, 4, 32, 6, 3),
    F('dhokla', 'Dhokla', '4 pieces (100 g)', 100, 160, 6, 26, 4, 2),
    F('thepla', 'Methi thepla', '1', 40, 130, 3, 17, 5, 2),
    F('momos', 'Veg momos (steamed)', '6 pieces', 180, 230, 7, 38, 5, 3),
    F('litti-chokha', 'Litti chokha', '2 litti + chokha', 250, 450, 12, 60, 18, 8),
    F('egg-bhurji', 'Egg bhurji', '2 eggs', 130, 220, 13, 4, 17, 1),
    F('boiled-egg', 'Boiled egg', '1 large', 50, 75, 6, 0.5, 5, 0),
    F('chicken-tikka', 'Chicken tikka', '6 pieces (150 g)', 150, 260, 38, 5, 10, 1),
    F('tandoori-leg', 'Tandoori chicken leg', '1 leg quarter', 200, 260, 30, 4, 14, 0.5),
    F('paneer-raw', 'Paneer (raw)', '100 g', 100, 265, 18, 3.5, 20, 0),
    F('soya-chunks', 'Soya chunks (dry weight)', '50 g', 50, 172, 26, 17, 0.3, 6.5),
    F('whey', 'Whey protein', '1 scoop (30 g)', 30, 120, 24, 3, 1.5, 0),
    F('masala-chai', 'Masala chai with sugar', '1 cup (150 ml)', 150, 90, 3, 13, 3, 0),
    F('sweet-lassi', 'Sweet lassi', '1 glass (250 ml)', 250, 260, 8, 40, 7, 0),
    F('gulab-jamun', 'Gulab jamun', '1 piece', 40, 150, 2, 20, 7, 0.3),
    F('jalebi', 'Jalebi', '2 pieces (50 g)', 50, 190, 1, 30, 8, 0.2),
    F('besan-ladoo', 'Besan ladoo', '1', 40, 190, 4, 20, 11, 1.5),
    F('banana', 'Banana', '1 medium', 118, 105, 1.3, 27, 0.4, 3),
    F('ghee', 'Ghee', '1 tsp (5 g)', 5, 45, 0, 0, 5, 0),
    F('oil', 'Cooking oil', '1 tbsp (14 g)', 14, 120, 0, 0, 14, 0)
  ];

  const api = { EXERCISES, ROUTINES, FOODS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TSL_DATA = api;
})(typeof self !== 'undefined' ? self : this);
