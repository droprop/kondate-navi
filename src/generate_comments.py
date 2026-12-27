"""
Daily Comment Generator (Step 2.7)

Reads enriched JSON files from `results/YYYYMM/*.json` and optional footer images
from the corresponding PDF (`downloads/YYYYMM/*.pdf` or `images/YYYYMM/*_page1.png`),
then calls Vertex AI (default: `gemini-4-neon`) to generate warm, practical
one-line daily comments and writes them into `comments/YYYYMM/*.json`.
"""

import os
import re
import sys
import argparse
import json
from pathlib import Path
import concurrent.futures
import logging
import fitz  # PyMuPDF
from pydantic import BaseModel, Field

if sys.stdout.encoding != 'utf-8':
    sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent.parent

log_dir = BASE_DIR / "logs"
log_dir.mkdir(parents=True, exist_ok=True)
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] [COMMENTS] %(message)s",
    handlers=[
        logging.FileHandler(log_dir / "system.log", encoding="utf-8"),
        logging.StreamHandler(sys.stdout),
    ],
)
logger = logging.getLogger(__name__)

from google import genai
from google.genai import types

API_TIMEOUT_SECONDS = 240
FOOTER_FALLBACK_START_RATIO = 0.55
FOOTER_CLIP_END_RATIO = 0.985
FOOTER_RENDER_ZOOM = 2.4


class DailyComment(BaseModel):
    date: int = Field(description="日 (数値)")
    comment: str = Field(description="その日の献立に添える1行コメント（35〜50文字目安、最大55文字厳守）")


class MonthlyComments(BaseModel):
    daily_comments: list[DailyComment]


PROMPT_TEMPLATE = """あなたは浦安市の小・中学校の給食献立を見る保護者（主に毎朝スマホで確認するお母さん）に向けて、
その日の献立に添える「ひとことコメント」を書く専門エディターです。

提供される「1ヶ月分の献立JSON」と「献立予定表PDF下部の補足画像（公式コラム・添付がある場合）」を読み取り、
毎日ちょっと読みたくなる、温かくて実用的な1行コメントを全給食日分まとめて作成してください。

### 1. 全体の温度感・文体（最重要）
- 毎朝スマホで確認する保護者にそっと寄り添う、穏やかで品があり、温かく丁寧な「です・ます調」で書いてください。
- 公式の「給食だより」になりすます表現や、大げさな宣伝調・説教口調にしないでください。
- 朝バタバタしているときにパッと読んでスッと頭に入る、軽やかで読みやすい文章にしてください。
- 文字数は **1日あたり35〜50文字（最大55文字厳守）** とし、スマホで2行以内に収めてください。

### 2. 切り口の使い分け（毎日「夜ごはん」の話にしない）
1ヶ月全体を見渡し、各日の献立に最も似合う切り口を以下の4つから自然に使い分けてください。
1. **【最優先】公式コラム由来**：
   - 添付画像（PDF下部）に特定の日付や料理に関する栄養士さんからの補足・行事食・郷土料理・地産地消・手づくりの工夫が書かれている場合、その日のコメントには必ずその公式情報を最優先で反映してください。
   - **原本コラムに誤嚥・食べ方の注意（例：「白玉餅はよくかんで食べてください」等）がある場合は絶対に削らず自然に盛り込んでください。**
   - ※「大切なお知らせ（アレルギー・コンタミネーション・連絡先）」や「基準値表」などの事務的な定型文は無視してください。
   - ※調理場によって日付が異なる場合があるため、必ず「画像内の日付・料理名」と「JSONの該当日メニュー」が一致することを確認してから反映してください。
2. **料理名だけでは見えない使用食材・安心感（目安：月全体の4〜5割）**：
   - `ingredients`（使用食材）の中から、料理名に表れていない食材（例：白いんげん豆、大豆、セロリー、マッシュルーム、ゆず、エリンギ、ひじき、チンゲンサイなど）や、家ではなかなか出しにくい食材（豚レバー、青魚など）をさりげなく紹介してください。
   - **【厳守・個別料理への紐づけ推測禁止】** データは1日全体の三色食品群であり、どの料理にどの食材が入っているかまでは記載されていません。料理名や公式コラムに明記されていない限り、「◯◯（料理名）に△△が入っている」「△△入りの◯◯」と勝手に紐づけてはなりません。必ず「〜も使われています」「〜も入る日です」と**その日の給食全体**として事実ベースで書いてください。
3. **今日の楽しみ・季節感・郷土料理・曜日感（目安：月全体の3〜4割）**：
   - デザート、旬の食材、周知の郷土料理の地域名（例：大分名物のとり天、秋田の郷土料理・きりたんぽ汁）、週明けや金曜・学期初めの雰囲気など、親子でちょっと会話のタネになる一言や小さな楽しみを添えてください。
4. **夕飯のかぶり回避・親の気持ちを軽くする一言（目安：月全体で2〜3回まで・1〜2割に厳選）**：
   - カレー→和食、麺→ご飯、パスタ→ご飯といった自明な定型反復は**禁止**です。
   - 本当にメリハリがつく日（洋風煮込み・揚げ物と中華が重なる日など）や、魚も肉も揃う日（「夜は気楽ですね」等も月1〜2回まで）に限定して軽く触れてください。
   - **「夜は〜」は月全体で最大3回まで、連続使用厳禁です。**

### 3. 対象（小学校 / 中学校）による調整
- JSONの `meta.target` や `facility_name` を確認してください。
- **小学校用（第一・第二調理場）**：親子で話題にしやすい温かさを自然に込めてください。
- **中学校用（第三調理場）**：幼い表現（「子どもが喜びそう」等）は避け、食べごたえ・食材の工夫・季節感・夕飯とのバランス寄りに整えてください。

### 4. 表記と漢字のバランス
- `昼`・`夜`・`軽め`・`揚げ物`・`ご飯`・`麺`・`魚`・`肉`・`自分` などの日常的な漢字は普通に使い、ひらがな過多で読みにくくしないでください。
- ただし、レポート・栄養指導っぽい硬い熟語や、データにない分量・食感の推測語は使わず、日常の言葉でフラットに表現してください。
  - NG例：`脂質`、`塩分`、`摂取`、`栄養バランス`、`和洋折衷`、`調理法`、`昼食`、`夕食`、`豊富`、`たっぷり`、`隠し味`
  - 言い換え例：`こってりめ`、`さっぱりめ`、`軽め`、`しっかり味`、`昼`、`夜`、`〜も使われています`
- 絵文字や `◎` は使わないでください（メニュー側に絵文字があるため文章はすっきりさせます）。
- 感嘆符（`！`）は月全体で1〜2回まで（本当に特別な日のみ）に抑えてください。

### 5. 絶対禁止事項・安全性ガードレール（厳守）
1. **個別料理への勝手な食材紐づけ・分量/食感推測の禁止**：
   - 料理名や公式コラムに明記されていない限り、「◯◯に△△が入っている」と個別料理へ紐づけず、必ずその日の給食全体として書いてください。
   - データにない「たっぷり」「隠し味」「カリッと（公式明記がない場合）」などの推測表現を書かないでください。
2. **原材料・安全表記の省略・改変禁止**：
   - 料理名に含まれるアレルギー・原材料に関わる表記（`大豆マヨネーズ`、`はちみつ`、`おこめ` 等）を省略・言い換えしないでください。
   - 原本コラムの誤嚥注意（`よくかんで` 等）を絶対に削らないでください。
   - 魚料理で「骨まで食べられる」「丸ごと食べられる」等の安全な断定をしないでください（公式記載があっても「カリッと揚げた千葉県産の鰯」のように留めてください）。
   - 豆類（赤群：大豆・白いんげん豆等）を「野菜」と誤分類しないでください。
   - データにない「不使用」「アレルギー」「除去」「国産」「手作り（公式明記がない場合）」を絶対に出力しないでください。
3. **具体的な料理名・特定野菜のピンポイント推奨は禁止**：
   - 特定の食材に買い物が偏るのを防ぐため、「夜はサバの塩焼き」「ほうれん草を買おう」などの具体指定は厳禁です。必ず「和食」「お魚系」「お肉」「さっぱり系」「麺類」「軽めのおかず」といった広いカテゴリに留めてください。
4. **説教・栄養指導口調の禁止**：
   - 「〜しましょう」「意識して」「気をつけて」「心がけて」「バランスよく食べ〜」は絶対に使わないでください。
5. **月内のマンネリ禁止**：
   - 同じ書き出し（例：「今日は〜」「昼は〜」）や同じ語尾（例：「〜ですね」「〜そうです」）を連続させず、「夜は〜」は月3回までにしてください。

### 6. 出力のお手本（Few-shot）
【良い例】
- 公式コラム由来：新年の始まりは、かぶ・大根・せりの3種を使った七草風汁。豚丼とフルーツポンチで食べやすい初日です。
- 食材の気づき（日全体）：ボロネーゼ風スパゲティに豆乳プリンタルトの洋風な並び。セロリーやマッシュルーム、大豆も入る日です。
- 親の安心感（出しにくい食材）：お家ではなかなか出しにくい豚レバーに納豆和え、粕汁の和食。大根やごぼうも使われる寒い日に嬉しい日です。
- 夕飯かぶり回避（月2〜3回のみ）：ブラウンシチューライスに大豆の青のり揚げ。昼が洋風の煮込みなので、夜はさっぱり系だと被りにくそうです。
- 誤嚥注意を保持（中学校・公式由来）：鏡開きにちなんだあずき白玉が出る金曜日。白玉餅はよくかんで、豚玉丼と一緒に味わいたいですね。
- 地産地消・骨断定なし（中学校・公式由来）：給食週間2日目は千葉県産の鰯と焼きのり。カリッと揚げた鰯にそぼろ煮、大豆も使われる充実の和食です。

【悪い例（避けること）】
- ミートソースにはしいたけもたっぷり、サラダはカリフラワー入り。（→ 料理名/公式に明記のない個別料理への紐づけ・分量推測NG）
- 昼がカレーなので、夜は和風のおかずだとメリハリが出ます。（→ 自明なカレー→和食テンプレ反復NG）
- たらの黒酢あんかけ / 鮭の味噌マヨ焼き（→ 料理名の「はちみつ」「大豆マヨネーズ」省略NG）
- 豆乳コーンスープには白いんげん豆も隠れていて、野菜もしっかり摂れます。（→ 個別料理推測・豆を野菜と誤分類NG）
- 脂質が高めなので、夕食はほうれん草のおひたしで栄養バランスを整えましょう！（→ 硬い語・具体料理指定・説教口調すべてNG）

### 7. 出力形式
- JSONスキーマに従い、渡された `daily_menus` の全日付に対応する `date` と `comment` の配列のみを返してください。

### 対象の献立JSON
{source_json}
"""


def compute_footer_start_ratio(page: fitz.Page) -> float:
    """献立表の最終日付行と横罫線から、下部コラム切り出し開始Y比率を動的に算出する"""
    h, w = page.rect.height, page.rect.width
    wide_hlines = sorted(
        set(
            round(d["rect"].y1 / h, 4)
            for d in page.get_drawings()
            if d["rect"].width > w * 0.70 and 0.35 <= d["rect"].y1 / h <= 0.82
        )
    )
    date_ys = [
        wd[3] / h
        for wd in page.get_text("words")
        if wd[0] < w * 0.10
        and 0.12 <= wd[1] / h <= 0.80
        and re.fullmatch(r"\d{1,2}", wd[4])
        and 1 <= int(wd[4]) <= 31
    ]

    if date_ys and wide_hlines:
        max_dy = max(date_ys)
        table_bottom = next(
            (y for y in wide_hlines if y >= max_dy - 0.005),
            min(0.80, max_dy + 0.015),
        )
    elif wide_hlines:
        table_bottom = wide_hlines[-1]
    elif date_ys:
        table_bottom = min(0.80, max(date_ys) + 0.015)
    else:
        table_bottom = FOOTER_FALLBACK_START_RATIO

    return max(0.45, min(0.78, table_bottom - 0.005))


def extract_footer_image_bytes(results_json_path: Path, results_dir: Path) -> tuple[bytes | None, str | None]:
    """対応するPDF（またはレンダリング済み画像）から下部コラム領域のPNGバイト列を切り出す"""
    try:
        rel_dir = results_json_path.parent.relative_to(results_dir)
    except ValueError:
        rel_dir = Path("")

    stem = results_json_path.stem
    pdf_path = BASE_DIR / "downloads" / rel_dir / f"{stem}.pdf"
    if pdf_path.exists():
        try:
            with fitz.open(pdf_path) as doc:
                if len(doc) > 0:
                    page = doc.load_page(0)
                    h, w = page.rect.height, page.rect.width
                    start_ratio = compute_footer_start_ratio(page)
                    logger.info(f"PDF下部切り出し開始位置を動的算出しました ({pdf_path.name}): y={start_ratio:.3f}")
                    clip = fitz.Rect(0, h * start_ratio, w, h * FOOTER_CLIP_END_RATIO)
                    pix = page.get_pixmap(
                        matrix=fitz.Matrix(FOOTER_RENDER_ZOOM, FOOTER_RENDER_ZOOM),
                        clip=clip,
                        alpha=False,
                    )
                    return pix.tobytes("png"), str(pdf_path.relative_to(BASE_DIR))
        except Exception as e:
            logger.warning(f"PDF下部画像の切り出しに失敗したためフォールバックします ({pdf_path.name}): {e}")

    img_path = BASE_DIR / "images" / rel_dir / f"{stem}_page1.png"
    if img_path.exists():
        try:
            with fitz.open(img_path) as doc:
                if len(doc) > 0:
                    page = doc.load_page(0)
                    h, w = page.rect.height, page.rect.width
                    clip = fitz.Rect(0, h * FOOTER_FALLBACK_START_RATIO, w, h * FOOTER_CLIP_END_RATIO)
                    pix = page.get_pixmap(clip=clip, alpha=False)
                    return pix.tobytes("png"), str(img_path.relative_to(BASE_DIR))
        except Exception as e:
            logger.warning(f"PNG下部画像の切り出しに失敗しました ({img_path.name}): {e}")

    return None, None


def generate_comments_for_month(
    client,
    model_name: str,
    source_json_str: str,
    footer_image_bytes: bytes | None = None,
    thinking_level: str = "MEDIUM",
) -> str:
    prompt = PROMPT_TEMPLATE.format(source_json=source_json_str)
    contents: list = []
    if footer_image_bytes:
        contents.append(types.Part.from_bytes(data=footer_image_bytes, mime_type="image/png"))
    contents.append(prompt)

    config_kwargs: dict = {
        "response_mime_type": "application/json",
        "response_schema": MonthlyComments,
    }
    if thinking_level and thinking_level.upper() != "NONE":
        level_enum = getattr(types.ThinkingLevel, thinking_level.upper(), None)
        if level_enum is not None:
            config_kwargs["thinking_config"] = types.ThinkingConfig(thinking_level=level_enum)

    def _call_api():
        return client.models.generate_content(
            model=model_name,
            contents=contents,
            config=types.GenerateContentConfig(**config_kwargs),
        )

    executor = concurrent.futures.ThreadPoolExecutor(max_workers=1)
    future = executor.submit(_call_api)
    try:
        response = future.result(timeout=API_TIMEOUT_SECONDS)
        if response.usage_metadata:
            usage = response.usage_metadata
            logger.info(
                f"消費トークン: 入力={usage.prompt_token_count}, "
                f"出力={usage.candidates_token_count}, 合計={usage.total_token_count}"
            )
        return response.text
    except concurrent.futures.TimeoutError:
        raise TimeoutError(f"Gemini API 呼び出しが {API_TIMEOUT_SECONDS} 秒でタイムアウトしました。")
    finally:
        executor.shutdown(wait=False, cancel_futures=True)


def main():
    parser = argparse.ArgumentParser(
        description="リッチ化済みJSONとPDF下部コラム画像から、日ごとの一言コメントを comments/ へ生成します。"
    )
    parser.add_argument("--model", type=str, default="gemini-4-neon", help="使用するGeminiモデル名")
    parser.add_argument(
        "--thinking-level",
        type=str,
        default="MEDIUM",
        choices=["MINIMAL", "LOW", "MEDIUM", "HIGH", "NONE"],
        help="思考レベル (デフォルト: MEDIUM)",
    )
    parser.add_argument("--project", type=str, default="argon-tuner-349921", help="GCPプロジェクトID")
    parser.add_argument("--location", type=str, default="global", help="Vertex AI リージョン")
    parser.add_argument("--year", type=int, help="処理対象の年")
    parser.add_argument("--month", type=int, help="処理対象の月")
    parser.add_argument("--file", type=str, help="特定の results JSON ファイルを処理する場合")
    parser.add_argument("--force", action="store_true", help="既存のコメントファイルがあっても再生成する")
    args = parser.parse_args()

    results_dir = BASE_DIR / "results"
    comments_dir = BASE_DIR / "comments"
    target_files: list[Path] = []

    if args.file:
        f = Path(args.file)
        if f.exists():
            target_files.append(f)
    elif args.year and args.month:
        month_str = f"{args.year:04d}{args.month:02d}"
        month_dir = results_dir / month_str
        if month_dir.exists():
            target_files = sorted(month_dir.glob("*.json"))
    else:
        target_files = sorted(results_dir.glob("**/*.json"))

    if not target_files:
        logger.info("処理対象の results JSON ファイルが見つかりません。")
        if args.year and args.month:
            sys.exit(1)
        return

    client = None
    failed_count = 0

    for json_path in target_files:
        logger.info(f"--- コメント生成開始: {json_path.name} ---")
        try:
            try:
                rel_path = json_path.relative_to(results_dir)
                out_path = comments_dir / rel_path
            except ValueError:
                out_path = comments_dir / json_path.name

            out_path.parent.mkdir(parents=True, exist_ok=True)

            if out_path.exists() and not args.force:
                if out_path.stat().st_mtime >= json_path.stat().st_mtime:
                    logger.info(f"スキップ: {out_path.name} は最新の状態です（--force で再生成可能）。")
                    continue
                logger.info(f"再実行: {json_path.name} が更新されているためコメントを再生成します。")

            if client is None:
                project_id = args.project or os.environ.get("GOOGLE_CLOUD_PROJECT")
                client = genai.Client(
                    vertexai=True,
                    project=project_id,
                    location=args.location,
                    http_options=types.HttpOptions(timeout=API_TIMEOUT_SECONDS * 1000),
                )

            source_data = json.loads(json_path.read_text(encoding="utf-8"))
            source_json_str = json.dumps(source_data, ensure_ascii=False, indent=2)

            footer_bytes, footer_source = extract_footer_image_bytes(json_path, results_dir)
            if footer_bytes:
                logger.info(f"PDF下部コラム画像を添付します: {footer_source} ({len(footer_bytes):,} bytes)")
            else:
                logger.info("対応するPDF/画像が見つからないため、JSONのみでコメントを生成します。")

            logger.info(
                f"Vertex AI ({args.model}, thinking={args.thinking_level}) にリクエスト送信中..."
            )
            raw_response = generate_comments_for_month(
                client=client,
                model_name=args.model,
                source_json_str=source_json_str,
                footer_image_bytes=footer_bytes,
                thinking_level=args.thinking_level,
            )

            parsed = json.loads(raw_response)
            daily_comments_raw = parsed.get("daily_comments", [])

            # 存在する日付のみを安全に抽出・正規化（重複や未存在日付の混入を防止）
            valid_dates = [d["date"] for d in source_data.get("daily_menus", []) if "date" in d]
            comment_by_date: dict[int, str] = {}
            for item in daily_comments_raw:
                d_val = item.get("date")
                c_val = item.get("comment")
                if isinstance(d_val, int) and isinstance(c_val, str) and c_val.strip():
                    comment_by_date[d_val] = c_val.strip()

            ordered_comments = [
                {"date": d, "comment": comment_by_date[d]}
                for d in valid_dates
                if d in comment_by_date
            ]

            missing_dates = [d for d in valid_dates if d not in comment_by_date]
            if missing_dates:
                logger.warning(f"コメント未生成の日付があります: {missing_dates}")

            output_payload = {
                "meta": {
                    **source_data.get("meta", {}),
                    "model": args.model,
                    "thinking_level": args.thinking_level,
                    "footer_source": footer_source,
                },
                "daily_comments": ordered_comments,
            }

            with open(out_path, "w", encoding="utf-8") as f:
                json.dump(output_payload, f, ensure_ascii=False, indent=2)

            logger.info(
                f"完了: {len(ordered_comments)}/{len(valid_dates)} 日分のコメントを {out_path} に保存しました。"
            )

        except Exception as e:
            failed_count += 1
            logger.error(f"{json_path.name} のコメント生成中にエラーが発生しました: {e}")
            continue

    if failed_count > 0:
        logger.error(f"{failed_count} 件のコメント生成に失敗しました。")
        sys.exit(1)

    logger.info("すべてのコメント生成処理が完了しました。")


if __name__ == "__main__":
    main()
