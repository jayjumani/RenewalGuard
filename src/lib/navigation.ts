export const sections = {
  "": ["Overview", "Take control of every recurring business expense."],
  subscriptions: ["All Subscriptions", "Manage your software subscriptions and recurring costs."],
  renewals: ["Renewals", "Track renewal dates and decide which subscriptions to keep."],
  departments: ["Departments", "Compare active subscriptions and monthly spending across teams."],
  reports: ["Reports", "Review your recurring costs and spending trends in USD."],
  activity: ["Activity History", "See changes made to your subscriptions."],
  settings: ["Settings", "Manage your profile and workspace details."],
};
export type Section = keyof typeof sections;
