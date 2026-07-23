import Link from "next/link";
import { notFound } from "next/navigation";
import { Reveal } from "@/lib/motion/Reveal";
import { LectureVideo } from "@/components/student/LectureVideo";
import { LecturePdfs } from "@/components/student/LecturePdfs";
import { StatePill } from "@/components/ui/StatePill";
import { ChevronRightIcon, FileTextIcon, PlayIcon } from "@/components/ui/icons";
import { requireStudentPage } from "@/app/_data/session";
import { getStudentLecture } from "@/app/_data/student";

export const dynamic = "force-dynamic";

export default async function LecturePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  // RLS in the query gates visibility; a lecture the student cannot see is 404.
  await requireStudentPage();
  const data = await getStudentLecture(id);
  if (!data) notFound();

  const { lecture, month, pdfs } = data;

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-10 md:py-14">
      <Reveal className="flex flex-col gap-4 border-b border-hairline pb-8">
        <Link
          href={`/months/${month.id}`}
          className="inline-flex w-fit items-center gap-1.5 text-[0.82rem] font-medium text-ink-2 hover:text-brand"
        >
          <ChevronRightIcon size={16} />
          محاضرات {month.displayName}
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="num text-[0.8rem] font-medium text-ink-3 tabular">
              المحاضرة {String(lecture.sequenceNumber).padStart(2, "0")}
            </span>
            <h1 className="font-display text-4xl font-bold text-ink">{lecture.title}</h1>
          </div>
          <div className="flex items-center gap-2">
            <StatePill tone="brand" icon={<PlayIcon size={13} />}>
              درس مصوّر
            </StatePill>
            <StatePill tone="neutral" icon={<FileTextIcon size={13} />}>
              <span className="num tabular">{pdfs.length}</span> ملفات
            </StatePill>
          </div>
        </div>
      </Reveal>

      <Reveal className="mt-8">
        <LectureVideo lectureId={lecture.id} />
      </Reveal>

      <Reveal className="mt-10">
        <h2 className="mb-4 font-display text-2xl font-bold text-ink">ملفّات المحاضرة</h2>
        <LecturePdfs lectureId={lecture.id} pdfs={pdfs} />
      </Reveal>
    </div>
  );
}
