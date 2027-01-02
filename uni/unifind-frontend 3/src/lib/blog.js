export const TOPICS = [
  { id: "admission", label: "Admission", hint: "How did applying as an international student go? Documents, visa, deadlines." },
  { id: "exams", label: "Exams", hint: "How difficult were the entrance and semester exams? How did you prepare?" },
  { id: "student-life", label: "Student life & dorms", hint: "What are the dormitories, classmates and everyday life like?" },
  { id: "costs", label: "Costs", hint: "What do you really pay per month: tuition, housing, food, transport, fees?" },
];

export const topicLabel = (id) => TOPICS.find((t) => t.id === id)?.label ?? id;

export const formatDate = (iso) => new Date(iso).toLocaleDateString("en-GB");
