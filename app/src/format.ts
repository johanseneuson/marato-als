export const MONTH = 30.44;

export const months = (days: number) => {
  const m = days / MONTH;
  return m < 1 ? "<1 mo" : `${Math.round(m)} mo`;
};

export const NUTRITION = { name: "Nutrition threshold", color: "var(--series-nutrition)" };
export const NIV = { name: "Breathing support (NIV) criteria", color: "var(--series-niv)" };
