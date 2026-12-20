export const sameAddress = (first, second) =>
  Boolean(first && second) && first.toLowerCase() === second.toLowerCase();

export const shortAddress = (address) =>
  address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "";

export const fundingPercent = (project) => {
  if (!project || !project.goal) return 0;
  return Math.min(100, Math.round((project.funded / project.goal) * 100));
};

export const projectProgress = (project) => {
  if (!project || !project.milestones?.length) return 0;
  const done = project.milestones.filter((milestone) => milestone.done).length;
  return Math.round((done / project.milestones.length) * 100);
};
