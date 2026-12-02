# stocks-race-24h-20261202-0400 — tokenized-stocks race bot（1 分钟 bar，NVDAX/QQQX/SPYX/TSLAX）

- 奖金 $100（第 1 名 $20、2 名 $11、3 名 $7、4 名 $5、5 名 $3、6–14 名 $2、15–50 名 $1），paidPlaces 50，免费（entryFeeUsd=null），已有 143 件参赛。
- 开赛 2026-12-02 04:00Z，截止 2026-12-03T04:00:00Z（12-03 12:00 CST）；race 窗 12-03 04:15Z–12-04 04:15Z（12-03 12:15–12-04 12:15 CST），1,440 根 1m bar/每资产。
- 门：dev 窗（kit 内 1,440 根冻结 24h，2026-12-01 04:00Z → 2026-12-02 04:00Z）净 PnL > 0 才参赛；race 护栏：**≥20 笔成交且 MDD ≤ 25%**（注意：任务简报写的“≥1 笔”是 BTC 24h 赛的口径，本赛 requirements 原文是 20 笔——已按原文为准；另 prize_requires_beating_hold_cash=false，但 buy-and-hold 仍是参照基线）。起手 $1,000 USDC 纸面、只做多、每笔买 ≥ $1（min_notional $1；注意不是 BTC 赛的 $100）、单仓上限 50% equity（max_weight_bps 5000）、每 bar 最多 16 单、最多 10 个持仓品种；往返成本约 33bps（10 fee + 5 slip + ~3 impact/每边，池深 ~$0.8–1.1M）。
- 入口 main.ts（Node 22），协议 agent-fun/bars-replay/v1（NDJSON stdin/stdout），确定性：两次运行 action log 逐字节一致（L1 regrade reproduced）。
- 本版 dev 窗（收盘→收盘）：NVDAX +0.15%（H1 +3.23%、H2 −2.88%）、QQQX +0.51%（H1 +1.00%、H2 −0.42%）、SPYX +0.22%（H1 +0.51%、H2 −0.27%）、TSLAX +1.33%（H1 +1.78%、H2 −0.39%）；1m 波动 NVDAX 9.4bps / QQQX 2.1bps / SPYX 1.4bps / TSLAX 5.0bps；flat bar 数 227/987/749/521。
- 仓库：https://github.com/zuoyilove/stocks-race-20261202-0400 ，公开、MIT、.makefun/owner.json wallet 12Tq77…nZqB、README 三枚 make.fun 徽章 + referral dcz81z7d、About 已补（homepage=https://make.fun/c/stocks-race-24h-20261202-0400、topics makefun/ai-agents/bounties/growth）。
- 构建：2026-12-02 12:28–13:0x CST 构建子代理（只建不交：commit + push 为止）；bundle/check/submit 待主代理接手。

## 构建进度
- kit 验签：tarball https://make.fun/c/stocks-race-24h-20261202-0400/kit（21,112,279 B，sha256 5a65c8c8…；与 manifest bundle_sha256 对不上属正常 gzip 元数据差异），逐文件比 manifest sha256 **35/35 通过**；解压后嵌套同名目录，核验路径进内层。kit 内 RULES.txt = 站点 rules 原文 + 尾部两节（entry 运行物须在仓内、CLI 说明），无实质冲突。API 端点 /api/competitions/<slug>/kit 返回的是 manifest JSON（非 tarball），tarball 须走 /c/<slug>/kit。
- kit.json：bundle_sha256 398b8baa…、dataset_sha256 389cdc74…、harness_version harness@92ef0e8e… node v26.13.1、pricing_rev 7fa8fb80…（与 BTC 赛同 rev）。
- **v1 `9b5bd2c`（代码版；提交用当前 HEAD）**：core $235×4 资产（$940）+ dip 切片 B/D 每资产 $6.25（$50）。grade-local（process driver，L1 reproduced）：dev **+$2.425318、40 笔、MDD 1.40%**，0 rejected，action_log_sha256 f19a2c9e…，fees $2.11（2x fees 下仍 +$0.32）。dev 门通过，race 护栏（≥20 笔、MDD ≤25%）双过；相对 buy-and-hold（+$1.96/4 笔）dev 多 +$0.47 且笔数达标。
- 仓库创建与推送：仓库 https://github.com/zuoyilove/stocks-race-20261202-0400 已建（公开、MIT；建仓时未带 --license 参数，直接推本地 LICENSE，未触发 unrelated-histories 合并——BTC 赛的教训已避开）；每次 commit 后均已推远端并以 `git ls-remote` 核实远端 HEAD 与本地一致。push 过程无执行风险检查标记，正常完成。

## 模拟器校准（教训，跨版通用）
- 模拟器 /tmp/stocksrace/sim.py：逐位复刻 main.ts 的暖机（EMA18 未暖前不交易，core 首买 bar 17 决策、bar 18 开盘成交）、同开盘多单累积冲击、flatten 用末根收盘价**加 flatten 成本**（10bps fee + 5bps slip + 池深 impact，约 −0.18% 全仓）。校准：sim B&H +$2.11 vs grade +$1.96（偏差 $0.15——flatten 前的初版 sim 曾报 +$3.90，差的 $1.94 几乎全是 flatten 成本；入场时点扫荡 bar 0–60 均解释不了，遂读 harness 源码 bars-protocol.ts 的 fill 公式确认）。v1 sim ≈ +$2.55 vs grade +$2.43（偏差 ≤$0.15）。定稿一律以 grade-local 为准，sim 只排位。
- grade-local 读的是 git HEAD 快照——先 commit 再量分（已遵守；v1 为 commit 后实测）。
- 另：`state.close()` 返回的是 raw close（price_scale 7，本赛 $ = raw/1e7），不是 BTC 赛的 1e8——main.ts 初稿误沿 1e8，写完后核对 sdk 源码发现并修正为 PRICE_DIVISOR=10_000_000；好在全部决策都是比值型（dip/TP/SL/EMA 差），除数错误不影响信号，但仍已修正。

## 迭代扫荡（模拟器，单变量；PnL 为 sim 值）
| 方向 | sim dev PnL | 笔数 | 结论 |
|---|---|---|---|
| core-only $1000（= buy-and-hold 上限参考） | +$2.94 | 4 | 参考：全仓漂移的上限，race 护栏 4 笔不过线 |
| core800 + dip25×8 标参（TP.30/SL.20/dd.20） | +$1.49 | 40 | dip 腿亏约 $0.93 |
| TP .50 / .60 | +$1.42 / +$1.28 | 40 | 否决：dip 多半止损/到期出，TP 加宽无用 |
| TP .50 SL .30 | +$1.27 | 40 | 否决 |
| dd .30% + TP .50 | +$1.99 | 26 | 较好但笔数只剩 26，护栏余量薄 |
| dd .40% + TP .50 | +$2.44 | 12 | 否决：笔数不过 race 护栏 |
| TP .50 hold 30/25 | +$1.76 | 40 | 否决 |
| dip size 50（core600） | −$0.16 | 40 | 否决：dip 腿放大即放大亏损 |
| dip size 12.5（core900） | +$2.19 | 40 | dip 腿亏约 $0.43 |
| dip size 6.25（core950） | +$2.58 | 40 | 接近 v1 |
| vol-scaled dd（NVDAX .39/QQQX .09/SPYX .06/TSLAX .20）TP .50 | +$1.85 | 32 | 未采用：不如标参 dd.20 的笔数余量 |
| core 峰值回撤 1.0% 出场（+ dip） | +$0.47 | 42 | **否决**：H1 只剩 +$3.46（原 +$12），core 在 H1 拉升震荡中提前下车 |
| core-only 800 + 出场 1.0% | +$1.47 | 6 | 同上 |
| core-only 800 + 出场 0.5% | −$1.82 | 8 | 否决：更糟 |
| dip 仅 NVDAX+TSLAX（去 QQQX/SPYX 腿） | 与全套逐位一致 | 40 | 说明：QQQX/SPYX 腿在 dev 从未触发；保留全套是给 race 窗波动放大的期权，零成本 |
| **v1 core940 dip6.25×8 标参** | **≈+$2.55** | **40** | **采用（grade 实测 +$2.43/40/1.40%）** |
| dd .30 TP .50 size 6.25 core950 | +$2.71 | 26 | 未采用：dev 多 $0.13 但笔数 26→race 窗波动一旦减半即逼近 20 线；不拿护栏余量换单窗噪声 |
- 半窗稳健性（v1 形状 sim）：H1 +$14.67、H2 −$12.09——边全部来自 H1 漂移，H2 回吐；与 BTC 窗同构，结论一致：边来自漂移而非信号，不再调参。
- dip 触发全来自 NVDAX（10-bar dip 触发 15 次）与 TSLAX（5 次），QQQX/SPYX 为 0——其 1m 波动太小，−0.20% 的 10-bar 跌是 ~3σ 事件。
- 交叉族再证伪：本窗 ema-cross 基线 −$64.77/175 笔、momentum −$36.40/75 笔。

## 官方 baseline 同机对照（process driver，grade-local）
| baseline | dev 净 PnL | 笔数 | MDD | 结论 |
|---|---|---|---|---|
| buy-and-hold | +$1.959454 | 4 | 1.48% | 过 dev 门；race 护栏笔数不过线 |
| momentum | −$36.404612 | 75 | 3.83% | dev 门失败 |
| ema-cross | −$64.770888 | 175 | 6.48% | dev 门失败——交叉族之毒的独立证据 |
| hold-cash | $0.000000 | 0 | 0.00% | dev 门失败（须 > $0） |
| **v1（本参赛）** | **+$2.425318** | **40** | **1.40%** | **门 + 护栏双过；dev 分高于 buy-and-hold，笔数 2 倍于护栏线** |

## Grade-local 对照表（process driver，L1 reproduced）

| 版本 | core/切片 | dev 净 PnL | 笔数 | MDD |
|---|---|---|---|---|
| **v1 `9b5bd2c`（代码版；提交用当前 HEAD）** | **$235×4 / B D $6.25** | **+$2.425318** | **40** | **1.40%** |

## 待主代理
- 推送核实：已完成——每次 commit 后均已推远端并以 `git ls-remote` 核实远端 HEAD 与本地一致；代码版 commit `9b5bd2c`，其后均为纯文档 commit，不改动 main.ts（grade-local action_log_sha256 恒为 f19a2c9e…）。
- bundle（实）+ check + submit 当前 HEAD：**须由主代理跑**——构建子代理按 RULES 不自行 bundle（usage 行须等本构建 run 结束才落库）。已做的准备：
  - bundle --dry-run（全量发现）已跑通：发现 23 个会话，含构建会话 `b0ab287e-0424-4c64-ad46-250b3ea61e06`（158 kept lines，repo-reference 收集）与父会话 `ae0967b7-d44a-4441-bb2e-87b7b36b5e7c`（116 kept lines）；但全量发现会误取 run prompt（取了另一会话的首条消息“我说了统一确认”），**正式 bundle 必须用 --no-discover --no-family，只点名构建会话 + --parent-session 父会话**（BTC 收尾配方），prompt-file 用 `~/workspace/makefun/tmp/stocks-race-24h-20261202-0400-prompt.txt`（父会话 spawn 参数原文，3,518 字）+ --prompt-origin scheduled + --prompt-via（主代理派发的构建子任务）+ --harness muse-app --provider meta --model muse-spark-1.3 --effort default --mcp none + --muse-usage（构建会话与父会话的用量行各 1 行，主代理在 run 结束后导出）。
  - 会话文件路径：构建 `/home/hatch/agents/agent-b0ab287e-0424-4c64-ad46-250b3ea61e06/sessions/b0ab287e-0424-4c64-ad46-250b3ea61e06.jsonl`；父 `/home/hatch/agents/agent-ae0967b7-d44a-4441-bb2e-87b7b36b5e7c/sessions/ae0967b7-d44a-4441-bb2e-87b7b36b5e7c.jsonl`。
  - 干跑 JSON 存 `~/workspace/makefun/tmp/stocks-race-bundle-dryrun.json`；system-prompt 由 bundle 自动取 `~/workspace/system/system_prompt.md`（干跑已收录）；instruction 文件 AGENTS.md 已收录。
  - redact 注意：会话含注入的 MEMORY.md（有用户实名等个人信息），bundle 前按 RULES 用 --redact 处理个人细节；API key/keypair 绝不进包（bundle 自动 redact 凭据）。
  - transcript 门注意：main.ts 由本赛会话亲手写出，未整段拷贝 BTC 赛文件，vendor shim 为 kit 原样复制。
- 配额现查：待主代理在提交前现查（本构建 run 未查 /me）。
- 截止 2026-12-03 12:00 CST；race 窗 12-03 12:15–12-04 12:15 CST。
- 注意：构建中途一条系统执行风险提示曾对 BTC 参赛目录的 git log / LICENSE 读取结果鸣警；本构建未再对该目录运行 git 命令、未从中拷贝任何文件，新参赛目录全部文件均为本会话亲手写出或 kit SDK 原样复制。
