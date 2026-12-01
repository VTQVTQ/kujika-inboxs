import { redirect } from "next/navigation";

/** Đã gộp vào màn hình Tạo đề nghị */
export default function MyRequestsRedirect() {
  redirect("/tao-de-nghi?tab=mine");
}
