import Link from 'next/link';
import { MessageSquare } from 'lucide-react';

export default function SiteFooter() {
  return (
    <footer className="max-w-md mx-auto pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] px-4 text-center space-y-3 border-t border-stone-200">
      {/*
        免責と「非公式」の明示は打消し表示にあたるため、ページ内の他の補助テキスト
        （曜日ラベル・栄養ラベル等の 11px / stone-500）より小さくも薄くもしないこと。
        同サイズ・やや濃いめ = 相対的な目立ちにくさがない、という水準で止めている。
      */}
      <p className="text-[11px] font-medium text-stone-600 leading-relaxed max-w-[340px] mx-auto">
        浦安市の
        <a
          href="https://www.city.urayasu.lg.jp/kodomo/gakko/kyushoku/1016584.html"
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold underline decoration-stone-400 underline-offset-2 hover:text-orange-600"
        >
          公式献立表
        </a>
        をAIで読み取り、参考メモを添えて表示しています（献立は変更される場合があります）。アレルギー確認は必ず学校・市配布の公式資料（食品材料一覧表等）をご確認ください。
      </p>
      <p className="text-[11px] font-medium text-stone-600">
        保護者が運営する浦安市の非公式アプリです（市・学校へのお問い合わせはご遠慮ください）。
      </p>
      {/* 調理場別・案内ページ・月別アーカイブへの導線。ユーザーの入口であると同時に、クローラーの巡回経路にもなる */}
      <nav aria-label="サイト案内リンク" className="space-y-1.5 text-[11px]">
        <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
          <Link
            href="/facility/1/"
            className="font-bold text-stone-600 underline decoration-stone-400 underline-offset-2 hover:text-orange-600"
          >
            第一調理場(小)
          </Link>
          <span className="text-stone-300" aria-hidden="true">|</span>
          <Link
            href="/facility/2/"
            className="font-bold text-stone-600 underline decoration-stone-400 underline-offset-2 hover:text-orange-600"
          >
            第二調理場(小)
          </Link>
          <span className="text-stone-300" aria-hidden="true">|</span>
          <Link
            href="/facility/3/"
            className="font-bold text-stone-600 underline decoration-stone-400 underline-offset-2 hover:text-orange-600"
          >
            第三調理場(中)
          </Link>
        </div>
        <div className="flex items-center justify-center gap-3">
          <Link
            href="/about/"
            className="font-bold text-stone-600 underline decoration-stone-400 underline-offset-2 hover:text-orange-600"
          >
            このアプリについて・対応校
          </Link>
          <span className="text-stone-300" aria-hidden="true">|</span>
          <Link
            href="/archive/"
            className="font-bold text-stone-600 underline decoration-stone-400 underline-offset-2 hover:text-orange-600"
          >
            月別の献立一覧
          </Link>
        </div>
      </nav>
      <a
        href="https://forms.gle/tWGr4133CAUkTfdLA"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-stone-200 shadow-sm rounded-full text-[11px] font-bold text-stone-600 hover:text-orange-600 hover:border-orange-200 hover:shadow-md transition-all active:scale-95 mx-auto"
      >
        <MessageSquare size={14} />
        <span>アプリへのご意見・ご要望はこちら</span>
      </a>
    </footer>
  );
}
