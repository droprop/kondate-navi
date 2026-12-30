import type { Metadata } from 'next';
import Link from 'next/link';
import { UtensilsCrossed } from 'lucide-react';
import { SITE_NAME } from './site';

export const metadata: Metadata = {
  title: `ページが見つかりません｜${SITE_NAME}`,
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#FAF6EE] text-stone-800 flex items-center justify-center p-4">
      <main className="max-w-md w-full bg-white rounded-3xl border border-stone-100 shadow-sm p-6 text-center space-y-4">
        <div className="w-14 h-14 bg-orange-100 text-orange-600 rounded-2xl flex items-center justify-center mx-auto">
          <UtensilsCrossed size={28} />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-bold text-stone-800">
            ページが見つかりません
          </h1>
          <p className="text-xs text-stone-500 leading-relaxed">
            お探しのページは移動したか、URLが変更された可能性があります。下のリンクから献立ページをご覧ください。
          </p>
        </div>
        <div className="space-y-2 pt-1">
          <Link
            href="/"
            className="block w-full py-2.5 px-4 rounded-2xl bg-orange-500 text-white text-sm font-bold shadow-sm hover:bg-orange-600 transition"
          >
            今日の給食献立（トップ）へ
          </Link>
          <div className="grid grid-cols-3 gap-1.5">
            <Link
              href="/facility/1/"
              className="py-2 px-2 rounded-xl bg-stone-50 border border-stone-200 text-xs font-bold text-stone-700 hover:border-orange-300 hover:text-orange-600 transition"
            >
              第一調理場
            </Link>
            <Link
              href="/facility/2/"
              className="py-2 px-2 rounded-xl bg-stone-50 border border-stone-200 text-xs font-bold text-stone-700 hover:border-orange-300 hover:text-orange-600 transition"
            >
              第二調理場
            </Link>
            <Link
              href="/facility/3/"
              className="py-2 px-2 rounded-xl bg-stone-50 border border-stone-200 text-xs font-bold text-stone-700 hover:border-orange-300 hover:text-orange-600 transition"
            >
              第三調理場
            </Link>
          </div>
          <Link
            href="/archive/"
            className="block text-xs font-bold text-stone-600 hover:text-orange-600 underline pt-1"
          >
            月別の献立一覧をみる
          </Link>
        </div>
      </main>
    </div>
  );
}
