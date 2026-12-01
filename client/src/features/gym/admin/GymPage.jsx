import { PageHeader } from "../../../pages/admin/ui";
import { GymPanel } from "./GymPanel";

// Sidebar entry for the Programming Gym (also reachable from Website → Gym).
export const GymPage = () => (
  <>
    <PageHeader title="Programming Gym" subtitle="Math and low-level C entries shown at methynix.com/gym." />
    <GymPanel />
  </>
);
