interface ThermalGuideModalProps {
  onClose: () => void;
}

export function ThermalGuideModal({ onClose }: ThermalGuideModalProps) {
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#040911]/82 p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="thermal-guide-title"
    >
      <div className="w-full max-w-[860px] max-h-[92vh] overflow-y-auto rounded-[22px] border border-white/15 bg-[#080e18] px-5 py-5 sm:px-7 sm:py-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4 mb-5">
          <div>
            <h2
              id="thermal-guide-title"
              className="m-0 text-lg sm:text-2xl font-black text-amber-300"
            >
              راهنمای جامع ترمال فلایینگ و پرواز کوهستانی (سایت ویس کرمانشاه)
            </h2>
            <p className="m-0 mt-1 text-xs sm:text-sm text-slate-400">
              تکنیک‌های حرفه‌ای شکار ستون حرارتی، مرکزگیری (Core Centering)، کنترل اکتیو بال و فرود ایمن در دشت بریموند
            </p>
          </div>
          <button
            type="button"
            data-testid="close-thermal-guide"
            onClick={onClose}
            className="shrink-0 rounded-xl border border-white/15 bg-white/5 hover:bg-white/15 text-slate-200 px-3 py-1.5 text-xs sm:text-sm font-bold cursor-pointer"
          >
            بستن [Esc]
          </button>
        </div>

        {/* 1. Thermal Triggers & Reading Veys */}
        <section className="mb-5">
          <h3 className="text-sm sm:text-base font-extrabold text-sky-300 m-0 mb-2.5">
            ۱. شناخت ترمال و نقاط جوشش حرارتی در بیشه‌کوه
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm text-slate-200 leading-relaxed">
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5">
              <div className="font-bold text-white mb-1">چشمه حرارتی (Thermal Trigger) کجاست؟</div>
              <p className="m-0 text-slate-300">
                صخره‌های آفتاب‌گیر دیواره بیشه‌کوه، دامنه‌های خاکی خشک و اطراف تپه آرامگاه ویس نازار سریع‌تر از دشت سبز گرم می‌شوند. ستون‌های هوای گرم از لبه‌های تیز صخره و مرز زمین خشک/سبز جدا می‌شوند و با باد جنوب‌غرب (۲۰۰° تا ۲۲۰°) کمی به سمت دشت متمایل می‌گردند.
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5">
              <div className="font-bold text-white mb-1">نشانه‌های بصری ترمال در آسمان</div>
              <p className="m-0 text-slate-300">
                زیر ابرهای کومولوس فعال، مسیر چرخش پرندگان شکاری (عقاب‌ها و بازها روی یال غربی) و کنده شدن گردوخاک روی دامنه بهترین نشانه‌های ترمال هستند. با کلید <span className="font-telemetry text-amber-300" dir="ltr">T</span> می‌توانید ستون‌های ترمال را روی صفحه و نقشه ببینید.
              </p>
            </div>
          </div>
        </section>

        {/* 2. Core Centering Technique */}
        <section className="mb-5">
          <h3 className="text-sm sm:text-base font-extrabold text-emerald-300 m-0 mb-2.5">
            ۲. تکنیک گام‌به‌گام مرکزگیری و اوج‌گیری در هسته ترمال (Core Centering)
          </h3>
          <div className="rounded-xl border border-emerald-400/25 bg-emerald-950/20 p-4 flex flex-col gap-2.5 text-xs sm:text-sm text-slate-200 leading-relaxed">
            <div>
              <strong className="text-emerald-300">گام اول — قانون مکث ۲ ثانیه‌ای (Lag Rule):</strong>{' '}
              وقتی با بوق پی‌درپی واریومتر وارد لیفت می‌شوید، فوراً نپیچید! حدود ۲ ثانیه مستقیم ادامه دهید تا بال به مرکز ستون (جایی که نرخ صعود بیشترین مقدار است) برسد. اگر بال یک طرف ناگهان بالا رفت، هسته دقیقاً همان سمت است.
            </div>
            <div>
              <strong className="text-emerald-300">گام دوم — چرخش نرم با حداقل نزول:</strong>{' '}
              برای گردش استاندارد در ترمال، ابتدا با برک سمت داخل (<span className="font-telemetry text-amber-300" dir="ltr">A</span> یا <span className="font-telemetry text-amber-300" dir="ltr">D</span>) دایره را شروع کنید و در حالت واقعی هم‌زمان با برک ملایم سمت بیرون بنک را تثبیت کنید تا دایره بیش از حد تنگ و پُرشار نشود.
            </div>
            <div>
              <strong className="text-emerald-300">گام سوم — اصلاح مرکز (Flatten &amp; Tighten):</strong>{' '}
              در حین چرخش ۳۶۰ درجه به عدد واریومتر دقت کنید: هر وقت واریومتر افت کرد، بال را ۱ تا ۲ ثانیه صاف‌تر کنید تا به سمت بخش قوی‌تر سر بخورد؛ به محض اوج‌گیری دوباره (<span className="font-telemetry text-emerald-300" dir="ltr">+3.0 m/s</span> به بالا) دایره را تنگ‌تر نگه دارید.
            </div>
            <div>
              <strong className="text-emerald-300">قانون ترافیک ترمال:</strong>{' '}
              همه خلبان‌هایی که وارد یک ترمال مشترک می‌شوند باید <strong>هم‌جهت</strong> با اولین خلبانِ داخل هسته بچرخند و همیشه خط دید هم‌ارتفاعی خود را حفظ کنند.
            </div>
          </div>
        </section>

        {/* 3. Active Piloting, Sink & Speedbar */}
        <section className="mb-5">
          <h3 className="text-sm sm:text-base font-extrabold text-amber-300 m-0 mb-2.5">
            ۳. پرواز فعال (Active Piloting)، خروج از سینک و جلوگیری از استال
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs sm:text-sm text-slate-200 leading-relaxed">
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5">
              <div className="font-bold text-white mb-1">عبور از حاشیه مکنده (Sink Ring)</div>
              <p className="m-0 text-slate-300">
                دور هر ترمال قوی یک حلقه هوای نزولی وجود دارد. در سینک‌ شدید ترمزها را کاملاً رها کنید و با رکاب اسپیدبار (<span className="font-telemetry text-amber-300" dir="ltr">Shift</span>) سریع از منطقه نزول عبور کنید.
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5">
              <div className="font-bold text-white mb-1">خط قرمز استال (Stall)</div>
              <p className="m-0 text-slate-300">
                کشیدن هم‌زمان برک بیش از حد (بیش از ۸۰٪ با <span className="font-telemetry text-amber-300" dir="ltr">S</span>) باعث استال و ریزش شدید می‌شود. در ورود و خروج ترمال، برک‌های طولانی و سنگین نگیرید.
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5">
              <div className="font-bold text-white mb-1">کنترل کلاپس در هوای گاستی</div>
              <p className="m-0 text-slate-300">
                اگر لبه بال در تلاطم بسته شد، با کشیدن ملایم برک سمت سالم مسیر را حفظ کنید و از کوبیدن ناگهانی هر دو برک خودداری کنید تا بال دوباره باز شود.
              </p>
            </div>
          </div>
        </section>

        {/* 4. Launch to LZ Strategy */}
        <section className="mb-4">
          <h3 className="text-sm sm:text-base font-extrabold text-sky-300 m-0 mb-2.5">
            ۴. استراتژی گام‌به‌گام سایت ویس (از تیکاف بیشه‌کوه تا فرود بریموند)
          </h3>
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm text-slate-300 leading-relaxed">
            <div>
              <strong className="text-white block mb-1">۱. تیکاف و Off-Riser اصولی</strong>
              دست‌ها را پایین کنار کمر روی بندهای قرمز A-Riser نگه دارید و با <span className="font-telemetry text-amber-300" dir="ltr">W</span> بال را بالا بکشید. پس از تثبیت بالای سر (۸۴٪+)، بلافاصله <span className="text-emerald-300 font-bold">Off A-Riser</span> کنید و دستگیره‌های برک را بگیرید.
            </div>
            <div>
              <strong className="text-white block mb-1">۲. ریج‌سورینگ تا شکار ترمال اول</strong>
              روی شیب جلوی بیشه‌کوه و کنار صخره آرامگاه ویس نازار در لیفت دینامیک دامنه حرکت کنید تا به اولین ستون حرارتی برسید و ارتفاع ذخیره کنید.
            </div>
            <div>
              <strong className="text-white block mb-1">۳. انتقال به دشت (Transition)</strong>
              هنگام حرکت به سمت دشت بریموند یا گیت‌های مسیر، نسبت گلاید (<span className="font-telemetry text-sky-300" dir="ltr">L/D</span>) و جهت باد را زیر نظر داشته باشید تا همیشه با حاشیه ارتفاع امن به پد فرود برسید.
            </div>
            <div>
              <strong className="text-white block mb-1">۴. تقرب نهایی و فلیر فرود (LZ)</strong>
              پشت ویندساک دایره فرود قرار بگیرید، روی باد تقرب کنید و در ارتفاع ۱ تا ۲ متری زمین با <span className="font-telemetry text-amber-300" dir="ltr">S</span> فلیر نرم و یک‌نواخت بزنید.
            </div>
          </div>
        </section>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black px-6 py-2.5 text-sm cursor-pointer"
          >
            متوجه شدم — بازگشت
          </button>
        </div>
      </div>
    </div>
  );
}
