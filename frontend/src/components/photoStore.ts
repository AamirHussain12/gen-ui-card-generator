const photosByEmployeeId = new Map<string, string>();

export function setEmployeePhoto(employeeId: string, dataUrl: string): void {
  photosByEmployeeId.set(employeeId, dataUrl);
}

export function getEmployeePhoto(employeeId: string): string | undefined {
  return photosByEmployeeId.get(employeeId);
}
