// Built-in exercise library. Custom exercises live in the saved data.
export const GROUPS = ['Chest', 'Back', 'Shoulders', 'Legs', 'Arms', 'Abs'];

const LIST = {
  Chest: ['Bench Press', 'Incline Bench Press', 'Dumbbell Bench Press', 'Incline Dumbbell Press', 'Cable Fly', 'Pec Deck'],
  Back: ['Lat Pulldown', 'Pull-ups', 'Seated Cable Row', 'Barbell Row', 'Dumbbell Row'],
  Shoulders: ['Shoulder Press', 'Dumbbell Shoulder Press', 'Lateral Raises', 'Front Raises', 'Reverse Pec Deck'],
  Legs: ['Squat', 'Leg Press', 'Leg Extension', 'Leg Curl', 'Romanian Deadlift', 'Calf Raises'],
  Arms: ['Barbell Curl', 'Dumbbell Curl', 'Hammer Curl', 'Triceps Pushdown', 'Overhead Triceps Extension'],
  Abs: ['Crunches', 'Plank', 'Leg Raises'],
};

export const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const BUILT_IN = GROUPS.flatMap((group) => LIST[group].map((name) => ({
  id: slug(name), name, group,
  timed: name === 'Plank',
  unilateral: name === 'Dumbbell Row',
})));
