"""
Master Automation Pipeline

Usage: python src/run_pipeline.py [--year YYYY] [--month M] [--push] [--force]

This script chains together:
1. PDF Download
2. Gemini Transcription & Region Analysis
2.5. Menu Enrichment (Emojis & Main Dish Flags)
2.7. Daily Comment Generation (with PDF Footer Column Image)
3. JSON Aggregation
3.5. Quality Validation Gate
4. Publish (Optional, with --push)

Logs are universally captured into logs/system.log along with standard output.
"""

import sys
import os
import argparse
from datetime import datetime, timezone, timedelta
import subprocess
import logging

if sys.stdout.encoding != 'utf-8':
    sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
log_dir = os.path.join(BASE_DIR, "logs")
os.makedirs(log_dir, exist_ok=True)
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] [PIPELINE] %(message)s",
    handlers=[
        logging.FileHandler(os.path.join(log_dir, "system.log"), encoding="utf-8"),
        logging.StreamHandler(sys.stdout)
    ]
)
logger = logging.getLogger(__name__)

JST = timezone(timedelta(hours=9))


def main():
    parser = argparse.ArgumentParser(description="Master pipeline for downloading, parsing, and aggregating the school lunch menu.")
    parser.add_argument("--year", type=int, help="Target year (e.g. 2026)")
    parser.add_argument("--month", type=int, help="Target month (1-12)")
    parser.add_argument("--push", action="store_true", help="Git commit & push automatically after success")
    parser.add_argument("--force", action="store_true", help="Force re-transcription even if JSON exists")
    parser.add_argument("--force-comments", action="store_true", help="Force re-generating daily comments")
    args = parser.parse_args()

    now = datetime.now(JST)
    if not args.year or not args.month:
        target_month = now.month + 1
        target_year = now.year
        if target_month > 12:
            target_month = 1
            target_year += 1
    else:
        target_year = args.year
        target_month = args.month

    logger.info("====================================================")
    logger.info(f"🚀 Starting Pipeline for: {target_year}年 {target_month}月")
    if not args.year or not args.month:
        logger.info("   (Mode: Auto-detection based on current JST time)")
    else:
        logger.info("   (Mode: Manual override via arguments)")
    logger.info("====================================================")
    logger.info("Tip: If you want to target another month, use: python src/run_pipeline.py --year YYYY --month M")
    os.chdir(BASE_DIR)

    # Step 1: Download PDF
    logger.info("[Step 1] Triggering PDF Download Tool...")
    dl_cmd = [sys.executable, "src/download_menu.py", str(target_year), str(target_month)]
    result = subprocess.run(dl_cmd)
    if result.returncode != 0:
        logger.error(f"Failed to download PDF for {target_year}/{target_month}.")
        logger.info("The menu might not be published yet. Safely aborting pipeline to try again tomorrow.")
        sys.exit(1)

    # Step 2: Transcribe PDF into JSON
    logger.info("[Step 2] Triggering Vertex AI Image Analysis...")
    transcribe_cmd = [
        sys.executable, "src/transcribe_pdf.py",
        "--year", str(target_year),
        "--month", str(target_month)
    ]
    if args.force:
        transcribe_cmd.append("--force")
    result = subprocess.run(transcribe_cmd)
    if result.returncode != 0:
        logger.error("Transcribe tool crashed or timed out. Aborting pipeline.")
        sys.exit(1)

    # Step 2.5: Enrich JSON with Emojis and Main Dish flags
    logger.info("[Step 2.5] Triggering Vertex AI Menu Enrichment...")
    enrich_cmd = [
        sys.executable, "src/enrich_menu.py",
        "--year", str(target_year),
        "--month", str(target_month)
    ]
    result = subprocess.run(enrich_cmd)
    if result.returncode != 0:
        logger.error("Enrich tool crashed or timed out. Aborting pipeline.")
        sys.exit(1)

    # Step 2.7: Generate Daily Comments
    logger.info("[Step 2.7] Triggering Vertex AI Daily Comment Generation...")
    comments_cmd = [
        sys.executable, "src/generate_comments.py",
        "--year", str(target_year),
        "--month", str(target_month)
    ]
    if args.force or args.force_comments:
        comments_cmd.append("--force")
    result = subprocess.run(comments_cmd)
    if result.returncode != 0:
        logger.error("Comment generation tool crashed or timed out. Aborting pipeline.")
        sys.exit(1)

    # Step 3: Generate and aggregate data
    logger.info("[Step 3] Dispatching Data Aggregator...")
    generate_cmd = [
        sys.executable, "src/generate_data.py",
        "--year", str(target_year),
        "--month", str(target_month)
    ]
    result = subprocess.run(generate_cmd)
    if result.returncode != 0:
        logger.error("Failed to aggregate final data JSON.")
        sys.exit(1)

    # Step 3.5: Validate aggregated data (quality gate before publishing)
    logger.info("[Step 3.5] Running Data Quality Validation...")
    validate_cmd = [
        sys.executable, "src/validate_data.py",
        "--year", str(target_year),
        "--month", str(target_month)
    ]
    result = subprocess.run(validate_cmd)
    if result.returncode != 0:
        logger.error("Data validation found blocking errors. Aborting before publish to avoid serving bad data.")
        logger.error("Review the [VALIDATE] errors above. Re-run transcription with --force if needed.")
        sys.exit(1)

    # Step 4: Publish (Copy local + Push to GitHub + Firebase Hosting deploy)
    if args.push:
        logger.info("[Step 4] Running Publish Process...")
        publish_cmd = [
            sys.executable, "src/publish_data.py",
            "--year", str(target_year),
            "--month", str(target_month)
        ]
        result = subprocess.run(publish_cmd)
        if result.returncode != 0:
            logger.error("Publish tool failed. Aborting.")
            sys.exit(1)

    logger.info("=== Pipeline Processing Complete ===")
    logger.info(f"Artifacts ({target_year}_{target_month}) have been successfully processed.")


if __name__ == "__main__":
    main()
