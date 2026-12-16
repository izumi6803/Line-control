import { requireUser } from "@/lib/auth";
import { listEmployees, listSkills } from "@/services/employee.service";
import { listLineOptions } from "@/services/line.service";
import { EmployeesClient } from "@/components/employees/employees-client";

export default async function EmployeesPage() {
  const user = await requireUser();
  const [employees, lines, skills] = await Promise.all([
    listEmployees(user),
    listLineOptions(),
    listSkills(),
  ]);

  return (
    <EmployeesClient
      employees={employees}
      lines={lines}
      skills={skills}
      isAdmin={user.role === "ADMIN"}
      myLineId={user.lineId}
    />
  );
}
