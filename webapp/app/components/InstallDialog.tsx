'use client';

import { Download, ExternalLink, Heart, MoreVertical, Share, Smartphone } from 'lucide-react';
import { useModalDialog } from '../lib/useModalDialog';

export type InstallEnv =
  | 'in-app-ios'
  | 'in-app-android'
  | 'ios-safari'
  | 'ios-chrome'
  | 'android'
  | 'desktop';

interface InstallDialogProps {
  isOpen: boolean;
  onClose: () => void;
  installEnv: InstallEnv;
  canNativeInstall: boolean;
  isInstalling?: boolean;
  onNativeInstall?: () => void;
}

export default function InstallDialog({
  isOpen,
  onClose,
  installEnv,
  canNativeInstall,
  isInstalling = false,
  onNativeInstall,
}: InstallDialogProps) {
  const { ref, handleLightDismiss } = useModalDialog(isOpen);

  return (
    <dialog
      ref={ref}
      closedby="any"
      aria-labelledby="install-dialog-title"
      onClose={onClose}
      onClick={handleLightDismiss}
      className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-0 right-0 w-[calc(100%-2rem)] max-w-md mx-auto max-h-[calc(100dvh-2rem-env(safe-area-inset-bottom))] overflow-y-auto bg-white rounded-[2rem] z-50 p-6 shadow-2xl border border-stone-100 flex-col open:flex custom-scrollbar"
    >
      <div className="flex flex-col items-center text-center space-y-3 mb-5">
        <div className="bg-orange-100 p-3 rounded-2xl text-orange-600">
          <Smartphone size={30} />
        </div>
        <h2 id="install-dialog-title" className="text-xl font-bold text-stone-800 tracking-tight">
          {installEnv === 'desktop' ? 'アプリとして追加' : 'スマホにアプリとして追加'}
        </h2>
        <p className="text-sm text-stone-500 leading-relaxed font-medium">
          ホーム画面に追加すると、次回からアイコンをタップするだけで
          <strong>サクッと全画面</strong>で給食を確認できます。
        </p>
        <div className="w-full rounded-2xl bg-rose-50/70 border border-rose-100 px-3.5 py-2.5 text-left flex items-start gap-2">
          <Heart
            size={15}
            className="text-rose-500 fill-rose-500 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <p className="text-xs font-medium text-stone-700 leading-relaxed">
            ホーム画面から開くと、好きな料理をマークできる
            <strong>「お気に入りメニュー」</strong>や
            <strong>「朝・夕の通知」</strong>も使えるようになります（長期休みでも消えません）。
          </p>
        </div>
      </div>

      {canNativeInstall && onNativeInstall ? (
        <div className="space-y-3 mb-4">
          <button
            type="button"
            disabled={isInstalling}
            onClick={onNativeInstall}
            className="w-full py-3.5 bg-orange-500 text-white font-bold rounded-2xl shadow-lg shadow-orange-500/20 hover:bg-orange-600 active:scale-[0.98] transition flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Download size={18} aria-hidden="true" />
            <span>{isInstalling ? '追加の準備中...' : 'ホーム画面に追加する'}</span>
          </button>
          <p className="text-[11px] text-stone-500 text-center leading-relaxed">
            タップすると確認画面が表示されます
          </p>
        </div>
      ) : (
        <div className="bg-stone-50 rounded-2xl p-5 mb-5 border border-stone-100">
          {installEnv === 'in-app-ios' ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-stone-600 text-xs font-bold shadow-sm shrink-0 mt-0.5">
                  1
                </div>
                <p className="text-sm font-medium text-stone-700 flex-1 leading-relaxed">
                  LINEなどのアプリ内では追加できないため、画面右下のメニュー等から{' '}
                  <ExternalLink size={15} className="inline text-orange-600 mx-0.5" />{' '}
                  <strong>「Safariで開く」</strong>（デフォルトのブラウザで開く）をタップ
                </p>
              </div>
              <div className="w-px h-3 bg-stone-300 ml-3.5" />
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-stone-600 text-xs font-bold shadow-sm shrink-0 mt-0.5">
                  2
                </div>
                <p className="text-sm font-medium text-stone-700 flex-1 leading-relaxed">
                  Safariが開いたら、画面下部の{' '}
                  <Share size={15} className="inline text-blue-600 mx-0.5" />{' '}
                  <strong>共有ボタン</strong> → <strong>「ホーム画面に追加」</strong> をタップ
                </p>
              </div>
            </div>
          ) : installEnv === 'in-app-android' ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-stone-600 text-xs font-bold shadow-sm shrink-0 mt-0.5">
                  1
                </div>
                <p className="text-sm font-medium text-stone-700 flex-1 leading-relaxed">
                  アプリ内ブラウザでは追加できないため、画面右上（または右下）のメニューから{' '}
                  <ExternalLink size={15} className="inline text-orange-600 mx-0.5" />{' '}
                  <strong>「Chromeで開く」</strong>（デフォルトのブラウザで開く）をタップ
                </p>
              </div>
              <div className="w-px h-3 bg-stone-300 ml-3.5" />
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-stone-600 text-xs font-bold shadow-sm shrink-0 mt-0.5">
                  2
                </div>
                <p className="text-sm font-medium text-stone-700 flex-1 leading-relaxed">
                  Chromeが開いたら、右上の{' '}
                  <MoreVertical size={15} className="inline text-stone-600 mx-0.5" />{' '}
                  <strong>メニュー</strong> → <strong>「ホーム画面に追加」</strong> をタップ
                </p>
              </div>
            </div>
          ) : installEnv === 'ios-chrome' ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-stone-600 text-xs font-bold shadow-sm shrink-0 mt-0.5">
                  1
                </div>
                <p className="text-sm font-medium text-stone-700 flex-1 leading-relaxed">
                  画面<strong>右上</strong>（アドレスバー横）の{' '}
                  <Share size={15} className="inline text-blue-600 mx-0.5" />{' '}
                  <strong>共有ボタン</strong> をタップ
                </p>
              </div>
              <div className="w-px h-3 bg-stone-300 ml-3.5" />
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-stone-600 text-xs font-bold shadow-sm shrink-0 mt-0.5">
                  2
                </div>
                <p className="text-sm font-medium text-stone-700 flex-1 leading-relaxed">
                  少し下にスクロールして
                  <br />
                  <strong>「ホーム画面に追加」</strong> をタップ
                </p>
              </div>
            </div>
          ) : installEnv === 'ios-safari' ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-stone-600 text-xs font-bold shadow-sm shrink-0 mt-0.5">
                  1
                </div>
                <p className="text-sm font-medium text-stone-700 flex-1 leading-relaxed">
                  画面下部のメニューから{' '}
                  <Share size={15} className="inline text-blue-600 mx-0.5" />{' '}
                  <strong>共有ボタン</strong> をタップ
                </p>
              </div>
              <div className="w-px h-3 bg-stone-300 ml-3.5" />
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-stone-600 text-xs font-bold shadow-sm shrink-0 mt-0.5">
                  2
                </div>
                <p className="text-sm font-medium text-stone-700 flex-1 leading-relaxed">
                  少し下にスクロールして
                  <br />
                  <strong>「ホーム画面に追加」</strong> をタップ
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-stone-600 text-xs font-bold shadow-sm shrink-0 mt-0.5">
                  1
                </div>
                <p className="text-sm font-medium text-stone-700 flex-1 leading-relaxed">
                  画面右上（または右下）の{' '}
                  <MoreVertical size={15} className="inline text-stone-600 mx-0.5" />{' '}
                  <strong>メニュー</strong> をタップ
                </p>
              </div>
              <div className="w-px h-3 bg-stone-300 ml-3.5" />
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-stone-600 text-xs font-bold shadow-sm shrink-0 mt-0.5">
                  2
                </div>
                <p className="text-sm font-medium text-stone-700 flex-1 leading-relaxed">
                  <strong>「ホーム画面に追加」</strong> または
                  <br />
                  <strong>「アプリをインストール」</strong> をタップ
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={onClose}
        className="w-full py-3.5 bg-stone-800 text-white font-bold rounded-2xl active:scale-[0.98] transition-transform shadow-md"
      >
        とじる
      </button>
    </dialog>
  );
}
