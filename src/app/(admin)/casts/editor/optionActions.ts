"use server";
import { fetchOfficialCastOptions, fetchOfficialOptions } from "@/lib/official";

export async function loadOfficialOptions() {
  return fetchOfficialOptions();
}

export async function loadOfficialCastOptions(castId: number) {
  return fetchOfficialCastOptions(castId);
}
