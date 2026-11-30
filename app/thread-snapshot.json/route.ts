import { NextResponse } from "next/server";
import snapshot from "@/data/thread-snapshot.json";

export function GET() {
  return NextResponse.json(snapshot);
}
