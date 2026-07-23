import Link from "next/link";
import { Brand } from "@/components/layout/Brand";
import { buttonClass } from "@/components/ui/Button";
import { Reveal } from "@/lib/motion/Reveal";
import { ProjectileSketch } from "@/components/marketing/ProjectileSketch";
import {
  BookOpenIcon,
  CalendarIcon,
  ShieldCheckIcon,
  UserIcon,
} from "@/components/ui/icons";

const steps = [
  {
    n: "١",
    title: "اطلب الوصول إلى الشهر",
    body: "تصفّح أشهر المادّة واطلب الاشتراك في الشهر الذي تريد دراسته بضغطة واحدة.",
  },
  {
    n: "٢",
    title: "يؤكّد الأستاذ ويوافق",
    body: "بعد تأكيد الدفع خارج المنصّة، يوافق الأستاذ على طلبك، فيُفتح لك الشهر مباشرة.",
  },
  {
    n: "٣",
    title: "تُشاهد المحاضرات والملفّات",
    body: "محاضرة مُصوّرة وملفّات نظرية ومسائل لكلّ درس، مُرتّبة بالتسلسل داخل المنصّة.",
  },
];

export default function LandingPage() {
  return (
    <div className="flex flex-1 flex-col">
      {/* header */}
      <header className="sticky top-0 z-[var(--z-sticky)] border-b border-hairline bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5">
          <Brand />
          <div className="flex items-center gap-2">
            <Link href="/login" className={buttonClass("ghost", "sm")}>
              تسجيل الدخول
            </Link>
            <Link href="/signup" className={buttonClass("primary", "sm")}>
              إنشاء حساب
            </Link>
          </div>
        </div>
      </header>

      {/* hero */}
      <section className="relative overflow-hidden border-b border-hairline">
        <div className="graph-paper-fine pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" />
        <div className="pointer-events-none absolute -top-24 start-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-brand/5 blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto grid w-full max-w-6xl items-center gap-12 px-5 py-16 md:py-24 lg:grid-cols-[1.05fr_0.95fr]">
          <Reveal className="flex flex-col items-start gap-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-brand/20 bg-brand-tint px-3 py-1 text-[0.72rem] font-semibold text-brand-ink">
              <span className="h-1.5 w-1.5 rounded-full bg-brand" />
              منهاج الفيزياء للثانوية
            </span>
            <h1 className="font-display text-[2.6rem] font-bold leading-[1.15] text-ink sm:text-6xl">
              الفيزياء،
              <br />
              مُنظّمة شهراً بشهر.
            </h1>
            <p className="max-w-md text-[1.02rem] leading-relaxed text-ink-2">
              محاضرات مُصوّرة وملفّات مُرتّبة لكلّ شهر. تطلب الوصول، يوافق الأستاذ، فتبدأ الدراسة بلا فوضى ولا روابط ضائعة.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/signup" className={buttonClass("primary", "lg")}>
                أنشئ حسابك
              </Link>
              <Link href="/login" className={buttonClass("secondary", "lg")}>
                لديّ حساب بالفعل
              </Link>
            </div>
          </Reveal>

          <Reveal delay={0.15} className="relative">
            <div className="rounded-xl border border-hairline bg-surface/80 p-6 [box-shadow:var(--shadow-lift)] backdrop-blur-sm sm:p-8">
              <div className="mb-4 flex items-center justify-between">
                <span className="font-display text-lg text-ink">الحركة المقذوفة</span>
                <span className="num rounded-md bg-paper-sunk px-2 py-1 text-[0.72rem] text-ink-2 tabular">
                  الدرس 02
                </span>
              </div>
              <ProjectileSketch />
              <p className="mt-4 text-[0.82rem] leading-relaxed text-ink-3">
                كلّ درس يبدأ من الرسم، ثم المسألة، ثم الحلّ. كما في الصفّ تماماً.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* how it works — a genuine ordered sequence */}
      <section className="border-b border-hairline">
        <div className="mx-auto w-full max-w-6xl px-5 py-16 md:py-20">
          <Reveal className="mb-10 max-w-xl">
            <h2 className="font-display text-3xl font-bold text-ink sm:text-4xl">كيف تصل إلى المحتوى؟</h2>
            <p className="mt-3 text-[0.98rem] leading-relaxed text-ink-2">
              ثلاث خطوات فقط تفصلك عن محاضرات الشهر. لا بوّابة دفع إلكترونية، بل تأكيد مباشر من الأستاذ.
            </p>
          </Reveal>
          <Reveal stagger className="grid gap-5 md:grid-cols-3">
            {steps.map((s, i) => (
              <div key={s.n} className="relative flex flex-col gap-3 rounded-lg border border-hairline bg-surface p-6">
                <div className="flex items-center gap-3">
                  <span className="font-display num flex h-10 w-10 items-center justify-center rounded-md bg-brand text-lg font-bold text-white">
                    {s.n}
                  </span>
                  {i < steps.length - 1 && (
                    <span className="hidden h-px flex-1 bg-gradient-to-l from-transparent to-hairline-strong md:block" />
                  )}
                </div>
                <h3 className="text-[1.05rem] font-semibold text-ink">{s.title}</h3>
                <p className="text-[0.9rem] leading-relaxed text-ink-2">{s.body}</p>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      {/* value — asymmetric bento with varied surfaces */}
      <section className="border-b border-hairline bg-paper">
        <div className="mx-auto w-full max-w-6xl px-5 py-16 md:py-20">
          <Reveal className="mb-10 max-w-xl">
            <h2 className="font-display text-3xl font-bold text-ink sm:text-4xl">لماذا هذه المنصّة؟</h2>
          </Reveal>
          <Reveal stagger className="grid gap-5 md:grid-cols-3">
            <div className="relative flex flex-col justify-between gap-8 overflow-hidden rounded-xl border border-brand/20 bg-brand p-7 text-white md:row-span-2">
              <div className="graph-paper pointer-events-none absolute inset-0 opacity-[0.12]" aria-hidden="true" />
              <div className="relative flex flex-col gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-white/15">
                  <ShieldCheckIcon size={24} />
                </span>
                <h3 className="font-display text-2xl font-bold">محتوى محميّ من التسريب</h3>
                <p className="text-[0.92rem] leading-relaxed text-white/85">
                  الفيديو يُشغّل بروابط مؤقّتة لا تُحفظ، وكلّ ملفّ يحمل اسم الطالب كعلامة مائية. لا زر تحميل، ولا رابط دائم.
                </p>
              </div>
              <p className="relative num text-[0.78rem] text-white/70 tabular">
                bunny stream · روابط موقّعة
              </p>
            </div>

            <div className="flex flex-col gap-3 rounded-xl border border-hairline bg-surface p-7">
              <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-brand-tint text-brand">
                <CalendarIcon size={22} />
              </span>
              <h3 className="text-[1.1rem] font-semibold text-ink">منظّم شهراً بشهر</h3>
              <p className="text-[0.9rem] leading-relaxed text-ink-2">
                كلّ شهر صندوق مستقلّ من المحاضرات. تشترك بالشهر الذي تحتاجه فقط، وتبقى أشهرك السابقة مفتوحة.
              </p>
            </div>

            <div className="flex flex-col gap-3 rounded-xl border border-hairline bg-surface p-7">
              <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-brand-tint text-brand">
                <UserIcon size={22} />
              </span>
              <h3 className="text-[1.1rem] font-semibold text-ink">متابعة مباشرة من الأستاذ</h3>
              <p className="text-[0.9rem] leading-relaxed text-ink-2">
                الأستاذ نفسه يوافق على الطلبات ويرفع الدروس. لا وسطاء، ولا حسابات مشتركة بين الطلاب.
              </p>
            </div>

            <div className="flex items-center gap-4 rounded-xl border border-hairline bg-surface p-7 md:col-span-2">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-tint text-brand">
                <BookOpenIcon size={22} />
              </span>
              <div className="flex flex-col gap-1">
                <h3 className="text-[1.1rem] font-semibold text-ink">درس مكتمل في كلّ محاضرة</h3>
                <p className="text-[0.9rem] leading-relaxed text-ink-2">
                  فيديو الشرح، مع ملخّص نظري ومسائل محلولة وواجب، كلّها في صفحة الدرس الواحدة ومُرتّبة بالتسلسل.
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* closing CTA */}
      <section className="bg-ink">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-start gap-6 px-5 py-16 md:flex-row md:items-center md:justify-between md:py-20">
          <div className="max-w-lg">
            <h2 className="font-display text-3xl font-bold text-paper sm:text-4xl">ابدأ شهرك الأوّل الليلة</h2>
            <p className="mt-3 text-[0.98rem] leading-relaxed text-paper/70">
              أنشئ حسابك مجّاناً، واطلب الوصول إلى الشهر الذي تدرسه الآن.
            </p>
          </div>
          <Link href="/signup" className={buttonClass("quiet", "lg", "shrink-0")}>
            إنشاء حساب جديد
          </Link>
        </div>
      </section>

      <footer className="border-t border-hairline bg-paper">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-3 px-5 py-6 text-[0.8rem] text-ink-3 sm:flex-row">
          <p>© 2026 منصّة الأستاذ خالد ماضي التعليمية</p>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-ink-2">تسجيل الدخول</Link>
            <Link href="/signup" className="hover:text-ink-2">إنشاء حساب</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
