// 動物の図鑑。1 種 = 1 行。体型（PLAN）を土台に、違う所だけを書く。形は animals.js のシェーダーが 1 つの共通の型を曲げて作る
// 名前 体型 背の高さm 毛色 腹・模様の色 脚や顔の色 模様 すみか 群れの数 [上書き]
// 模様: 0 無地 1 縞 2 黒い斑点 3 網目 4 ぶち 5 白い斑点 6 細い縞 7 白黒の帯 8 前後で色ちがい 9 背すじ 10 うろこ 11 巻き毛 12 まだら
// すみか: g 草原 f 森 d 乾いた土地 m 高山 w 水辺 c 寒い所 F 人里（家畜）  fl: 1 縮こまって身を守る 2 円陣を組む 3 飛び立つ 4 ジグザグに逃げる
const PLAN = {
  dog: 'bl1.35 bw.34 bd.42 nl.34 na.75 nw.24 hs.44 sn.42 ear.2 lt.1 tl.6 tw.11 ta.6 run14',
  cat: 'bl1.55 bw.38 bd.42 nl.26 na.45 nw.28 hs.36 sn.62 ear.1 lt.13 tl.85 tw.07 ta.7 run16',
  bear: 'bl1.35 bw.62 bd.6 nl.2 na.2 nw.5 hs.44 sn.48 ear.1 lt.22 tl.08 tw.1 ta.8 run11 hump.05 hz.75',
  wea: 'bl2.1 bw.42 bd.5 nl.4 na.5 nw.34 hs.46 sn.5 ear.1 lt.14 tl.9 tw.13 ta.5 run7',
  deer: 'bl1.08 bw.32 bd.42 nl.56 na1 nw.2 hs.36 sn.45 ear.2 lt.075 tl.14 tw.09 ta.9 run17',
  ante: 'bl1.08 bw.33 bd.43 nl.46 na.9 nw.2 hs.34 sn.48 ear.18 ht1 hl.45 lt.075 tl.3 tw.05 ta1.2 run20 fl4',
  bov: 'bl1.35 bw.48 bd.56 nl.34 na.2 nw.36 hs.42 sn.62 ear.16 et1 ht2 hl.32 lt.13 tl.6 tw.05 ta1.35 run10',
  shp: 'bl1.2 bw.52 bd.58 nl.3 na.65 nw.3 hs.34 sn.5 ear.15 et1 lt.1 tl.16 tw.1 ta1.1 run9',
  goat: 'bl1.15 bw.4 bd.48 nl.36 na.85 nw.22 hs.34 sn.48 ear.18 et1 ht1 hl.32 lt.09 tl.14 tw.08 ta-.4 run11',
  eq: 'bl1.15 bw.36 bd.45 nl.62 na.8 nw.25 hs.46 sn.5 ear.13 mane1 lt.09 tl.55 tw.14 ta1.2 run18',
  gir: 'bl.72 bw.24 bd.32 nl.85 na1.15 nw.13 hs.22 sn.4 ear.09 et1 ht1 hl.07 lt.055 sl.18 tl.32 tw.03 ta1.4 run14',
  ele: 'bl1.12 bw.52 bd.62 nl.1 na.1 nw.5 hs.42 sn.75 ear.5 et2 ht6 hl.42 trk.72 lt.23 tl.4 tw.03 ta1.3 run10 fl2',
  rhi: 'bl1.6 bw.6 bd.62 nl.25 na-.05 nw.5 hs.58 sn.6 ear.14 ht5 hl.4 lt.2 tl.3 tw.04 ta1.3 run11',
  hip: 'bl1.85 bw.72 bd.72 nl.2 na.1 nw.6 hs.72 sn1 ear.07 lt.2 tl.15 tw.05 ta1.3 run8',
  pig: 'bl1.5 bw.52 bd.6 nl.18 na.05 nw.5 hs.56 sn.42 ear.17 lt.12 tl.25 tw.04 ta.6 run11 fl4',
  cam: 'bl.95 bw.34 bd.4 nl.72 na.55 nw.18 hs.3 sn.55 ear.06 lt.09 hump.26 hz.48 tl.28 tw.05 ta1.3 run14',
  lla: 'bl1 bw.42 bd.46 nl.75 na1.35 nw.2 hs.3 sn.5 ear.17 lt.1 tl.2 tw.12 ta.9 run13',
  kan: 'bl1 bw.42 bd.5 nl.3 na1.1 nw.22 hs.32 sn.45 ear.24 lt.13 sl.42 tl1.1 tw.15 ta.75 gt1 run13',
  mon: 'bl1.15 bw.4 bd.44 nl.12 na.9 nw.26 hs.38 sn.75 ear.08 et1 lt.12 tl1 tw.07 ta-.2 run10 fl4',
  ape: 'bl.95 bw.62 bd.58 nl.1 na.7 nw.42 hs.42 sn.75 ear.05 et1 lt.2 sl.28 tl0 run8',
  rod: 'bl1.6 bw.62 bd.72 nl.1 na.2 nw.45 hs.56 sn.62 ear.09 lt.13 tl.12 tw.05 ta.8 run8 fl4',
  rab: 'bl1.35 bw.5 bd.62 nl.12 na.8 nw.3 hs.46 sn.62 ear.62 lt.13 tl.12 tw.2 ta-.5 gt1 run16 fl4',
  arm: 'bl1.6 bw.75 bd.82 nl.1 na0 nw.4 hs.5 sn.2 ear.15 lt.14 tl.8 tw.18 ta.8 run5 fl1',
  tor: 'bl1.35 bw1 bd.78 nl.36 na.35 nw.2 hs.28 sn.8 lt.2 tl.15 tw.1 ta.8 run.5 fl1 shell1',
  croc: 'bl2.9 bw1 bd.8 nl.2 na0 nw.75 hs1.5 sn.5 lt.2 tl3.2 tw.5 ta.12 run5',
  liz: 'bl2.2 bw.78 bd.72 nl.3 na.3 nw.45 hs.72 sn.55 lt.15 tl3.2 tw.28 ta.12 run6 fl4',
  sea: 'bl2.6 bw.95 bd.92 nl.45 na.75 nw.62 hs.56 sn.65 lt.16 sl.12 tl.5 tw.35 ta.15 run2.5 gt2',
  bst: 'bl.62 bw.36 bd.36 nl.75 na1.3 nw.09 hs.2 sn.35 lt.07 legs2 wing.3 tl.24 tw.2 ta.1 run19',
  wad: 'bl.5 bw.2 bd.2 nl.5 na1.15 nw.06 hs.24 sn.15 lt.035 legs2 wing1.1 tl.16 tw.12 ta.5 run14 fl3',
  fow: 'bl1.05 bw.5 bd.56 nl.32 na1.1 nw.17 hs.3 sn.25 lt.06 legs2 wing1.3 tl.45 tw.3 ta.05 run12 fl3',
  duk: 'bl1.5 bw.66 bd.66 nl.45 na1.15 nw.2 hs.46 sn.3 lt.08 legs2 wing1.9 tl.3 tw.3 ta.15 run13 fl3',
  rap: 'bl1 bw.42 bd.5 nl.18 na1 nw.28 hs.34 sn.3 lt.1 legs2 wing1.7 sl.5 tl.5 tw.26 ta.6 run14 fl3',
  pen: 'bl.42 bw.42 bd.86 nl.1 na1.4 nw.32 hs.32 sn.2 lt.1 legs2 wing.36 tl.14 tw.12 ta1 gt2 run1.6'
};
const T = `
@af
アフリカゾウ ele 3.2 877 766 655 0 gfd 26
シマウマ eq 1.3 eee eee 211 1 g 46 et0
グレビーシマウマ eq 1.45 eee fff 221 1 gd 22 ear.17
キリン gir 2.9 b73 edb cb9 3 gf 16
ヌー bov 1.35 555 443 111 6 g 90 sl.12 mane1 hl.28 run18 fl4 tl.6 tw.1
アフリカスイギュウ bov 1.55 322 332 211 0 gw 60 hl.42 fl2
トムソンガゼル ante .65 c84 fff 853 9 g 60
グラントガゼル ante .85 c96 fff 975 0 gd 34 hl.6
インパラ ante .9 b63 edb 852 0 gf 44 ht7 hl.62
スプリングボック ante .78 c73 fff 632 9 gd 60 hl.35
オリックス ante 1.2 aaa eee 222 0 gd 26 hl.75
セーブルアンテロープ ante 1.35 211 eee 211 0 gf 18 ht3 hl.6 mane.6
クーズー ante 1.4 a87 cba 765 6 f 12 ht7 hl.75 ear.24
エランド ante 1.6 b96 cb9 765 0 gm 26 bw.42 bd.52 hl.36
ボンゴ ante 1.25 a42 b53 211 6 f 6 ht7 hl.45 bw.4
ニャラ ante 1.1 654 765 b84 6 f 8 ht7 hl.5
ウォーターバック ante 1.25 765 cba 433 0 w 16 ht7 hl.55
リーチュエ ante 1 b74 fff 321 0 w 40 ht7 hl.6
トピ ante 1.2 953 a64 324 0 g 34 sl.14 hl.32
ハーテビースト ante 1.25 b75 dba 964 0 g 24 sl.15 hl.3 hs.42
ディクディク ante .36 987 cba 865 0 fd 4 hl.15 ear.24
クリップスプリンガー ante .55 a96 cba 865 12 m 4 hl.14
ダイカー ante .5 853 a75 421 0 f 3 hl.1
ジェレヌク ante .95 b75 eda 964 0 d 8 nl.95 na1.25 nw.1 hl.35
ライオン cat 1.05 c96 edb b85 0 g 12 mane2 ta1
チーター cat .8 da5 fed 221 2 g 4 bw.28 lt.1 run28
ヒョウ cat .7 c94 fed 221 2 gf 2 hs.38
サーバル cat .58 c95 fed 221 2 g 2 ear.24 lt.09 tl.45
ブチハイエナ dog .85 a86 a97 432 2 gd 16 sl.24 nl.42 hs.48 ear.14 tl.4
シマハイエナ dog .75 ba9 baa 321 6 d 5 sl.2 mane1
リカオン dog .72 432 da6 eda 4 g 18 ear.3 lt.08
ジャッカル dog .42 b85 dca a64 9 gd 5 ear.26
オオミミギツネ dog .34 a97 cba 332 0 gd 6 ear.55
シロサイ rhi 1.75 998 887 776 0 g 5
クロサイ rhi 1.55 776 665 554 0 fg 3 hs.5
カバ hip 1.5 755 b87 644 0 w 20
イボイノシシ pig .7 765 876 543 0 g 9 ht6 hl.2 mane1 ta-.9 tl.5
カワイノシシ pig .7 b52 b63 322 9 fw 9
ダチョウ bst 1.25 222 fff daa 8 gd 14 nl1.05
ホロホロチョウ fow .3 445 556 68a 2 g 40 nl.3 bd.66 run7
ホオジロカンムリヅル wad .85 777 eee 322 8 gw 20
コフラミンゴ wad .8 e9a fbc d57 0 w 120 nl.72
ハゲコウ wad 1 445 eee cbb 8 gw 10 hs.34
ヘビクイワシ wad .85 aaa bbb 222 8 g 2 nl.35 tl.5
ヒヒ mon .6 876 987 543 0 gf 30 sn.45 ta.9 tl.7
マンドリル mon .7 554 998 c33 0 f 20 sn.45 tl.1
アビシニアコロブス mon .55 111 eee eee 8 f 14 tl1.4 tw.16
ミーアキャット rod .3 b97 dcb 432 6 d 22 bl1 bd.5 bw.4 sl.7 tl.9 ta1 hs.4 sn.4 fl0
ツチブタ pig .6 ba9 ba9 876 0 g 1 ear.36 sn.25 tl.8 tw.16 sl-.08
ナイルワニ croc .55 664 aa8 553 10 w 9
ヒョウモンガメ tor .4 a84 432 875 3 g 3
ケヅメリクガメ tor .5 b96 876 a86 10 d 3
ナイルオオトカゲ liz .24 554 dc8 443 2 w 3
アンコーレ牛 bov 1.4 832 a53 821 0 F 26 hl1.05 hump.1 hz.72
ゼブ牛 bov 1.3 cba dcb 987 0 F 30 hump.18 hz.74 hl.4
アフリカヤギ goat .65 a75 edc 432 4 F 30
@cf
マルミミゾウ ele 2.4 877 766 655 0 f 10 ear.42
ゴリラ ape 1.1 222 333 111 8 f 9
チンパンジー ape .75 211 322 a87 0 f 16 bw.5
ボノボ ape .7 211 322 322 0 f 14 bw.45
オカピ gir 1.5 422 533 eee 6 f 3 nl.5 bl.95 bd.42 bw.3 sl.1 ear.2 lt.08 hs.32
コビトカバ hip .8 443 877 332 0 fw 2 hs.55
シタツンガ ante 1 854 a75 632 5 w 6 ht7
アカスイギュウ bov 1.15 a42 b53 732 0 f 16 hl.25
@mg
ワオキツネザル mon .42 999 eee 222 0 fd 24 tl1.5 ta-1 tw.13 sn.5
シファカ mon .5 eee fff 432 8 f 9 gt1 tl1.1
インドリ mon .6 111 eee eee 7 f 4 tl.1
アイアイ mon .36 322 433 211 12 f 2 ear.3 tl1.4 tw.22
フォッサ cat .38 853 a75 742 0 f 2 tl1.1 bl1.7
テンレック arm .15 543 765 543 12 f 6 tl0 sn.25
ホウシャガメ tor .34 443 dc6 986 3 d 5
パーソンカメレオン liz .22 385 6a7 274 6 f 3 ta1.4 hs.9
@na
ヒトコブラクダ cam 1.8 c96 dba a74 0 dF 30
アラビアオリックス ante 1 fff fff 432 0 d 22 hl.75
アダックス ante 1 eed fff cb9 0 d 14 ht7 hl.75
ドルカスガゼル ante .58 c95 fff a74 9 d 24
フェネック dog .2 ec9 fed ca7 0 d 8 ear.75 tl.8 tw.2
バーバリーシープ goat .95 b85 ca7 974 0 md 14 ht3 hl.55 mane1
ヌビアアイベックス goat .75 b96 edc 432 0 md 18 ht3 hl.85
スナネコ cat .26 cb8 edc 654 6 d 2 ear.24 hs.42
カラカル cat .48 b74 eca a63 0 d 2 ear.28 tl.4
トビネズミ rab .12 c96 fed ca7 0 d 14 ear.4 tl1.8 tw.05
バーバリーマカク mon .5 a86 cb9 a87 0 fm 26 tl0 fl0
ハイラックス rod .28 875 a97 764 0 md 16 tl0
アジアノロバ eq 1.15 ba8 eed 876 9 d 18 ear.2
アワシ種の羊 shp .7 edc eee 742 11 F 60 ear.2
ダマスカスヤギ goat .75 842 953 742 0 F 26 ear.42 ht0 hs.36
エジプトリクガメ tor .13 ca6 aa8 a95 3 d 3
@eu
アカシカ deer 1.25 854 a86 643 0 fgm 26 ht4 hl.85
ノロジカ deer .7 a63 dca 742 0 fg 9 ht4 hl.3 tl0
ダマジカ deer .9 b74 fed 863 5 fg 34 ht8 hl.55
イノシシ pig .85 443 554 322 12 f 22 mane1 sl.08
ヨーロッパバイソン bov 1.75 643 754 432 0 f 18 hump.2 hz.8 hl.2 mane1 fl2
シャモア goat .78 864 ca8 432 9 m 24 hl.22
アルプスアイベックス goat .9 875 a98 543 0 m 20 ht3 hl.9
ムフロン shp .75 743 eee 542 8 m 26 ht3 hl.7 lt.09 run14
オオカミ dog .8 887 bba 665 9 f 9 tw.15
アカギツネ dog .4 c52 fff 321 0 fgF 3 tw.24 tl.95 ear.26
ヨーロッパオオヤマネコ cat .65 b96 edc 543 2 f 1 tl.2 ear.2
ヒグマ bear 1.15 643 754 432 0 fm 3 hump.1
アナグマ wea .28 998 332 332 7 f 4 tl.3 bw.6 bd.62
ノウサギ rab .3 a85 eec 975 0 g 14 ear.7
アナウサギ rab .2 987 ddc 876 0 g 40
ヨーロッパハリネズミ arm .16 765 ca8 654 12 fF 4 tl.05 sn.25 bl1.4
アカリス rod .14 b52 fff a42 0 f 6 tl1.6 tw.32 ta-1 ear.2
アルプスマーモット rod .24 a86 ba8 875 0 m 16 tl.4 tw.16
ナベコウ wad .7 112 fff c22 0 w 3
シュバシコウ wad .75 fff 111 d32 8 wgF 12
クロヅル wad .8 999 aaa 332 8 w 40
ハイイロガン duk .4 987 cba e94 0 w 60
コブハクチョウ duk .55 fff fff e73 0 w 18 nl.95 nw.13
マガモ duk .22 987 aaa 264 8 w 40
ヨーロッパキジ fow .3 b52 c63 253 2 g 12 tl1.3
オオノガン fow .6 b85 fff aab 6 g 16
ヘルマンリクガメ tor .13 ca5 443 875 3 g 3
ホルスタイン bov 1.45 eee 111 eee 4 F 30 hl.1
シャロレー牛 bov 1.4 edc fed dcb 0 F 24 hl.14
シンメンタール牛 bov 1.4 b63 fed fed 4 F 24 hl.14
ハイランド牛 bov 1.2 b63 c74 a53 12 F 16 hl.75 mane1
メリノ羊 shp .72 eed fff ccb 11 F 80
サフォーク羊 shp .78 eee fff 222 11 F 70
ザーネンヤギ goat .8 fff fff fed 0 F 24 hl.2
ハフリンガー馬 eq 1.4 b74 c85 ed9 0 F 14
シャイヤー馬 eq 1.75 432 543 eee 0 F 9 lt.13 bw.44
ロバ eq 1.1 998 ddd 776 9 F 9 ear.32
マンガリッツァ豚 pig .75 ca7 db8 a86 11 F 18
ガチョウ duk .42 fff fff e83 0 F 24
鶏 fow .28 b52 c63 db3 0 F 30
@nd
トナカイ deer 1.1 987 ddc 765 0 cgfm 110 ht4 hl.8 nl.42 mane.6 run15
ヘラジカ deer 1.95 543 654 987 0 fw 3 ht8 hl.6 bd.46 hs.42 sn.75 hump.1 hz.78
ジャコウウシ bov 1.35 432 543 ba9 0 c 24 ht2 hl.34 mane1 bd.72 fl2 hump.1 hz.7
ホッキョクギツネ dog .3 eef fff eef 0 c 3 tw.26 tl1 ear.14
クズリ wea .4 322 a86 211 9 fc 1 bw.55 bl1.6 tw.2
ユキウサギ rab .3 fff fff 443 0 cg 16 ear.5
レミング rod .08 a74 dc9 432 9 c 40
ホッキョクグマ bear 1.45 eed ffe ddc 0 c 3 nl.36 hump0
セイウチ sea 1 a75 b86 854 12 cw 40 ht6 hl.4
タテゴトアザラシ sea .5 bbb ddd 333 8 cw 60
シロフクロウ rap .35 fff eee 554 5 c 2 hs.42
ライチョウ fow .22 eee fff 987 0 cm 18 tl.2
マガン duk .4 987 ba9 e85 6 w 90
オオハクチョウ duk .55 fff fff 332 0 w 40 nl1 nw.13
アイスランド馬 eq 1.25 a74 b85 ed9 0 F 24 bw.42
フィヨルド馬 eq 1.3 cb8 dc9 332 9 F 12
@si
シベリアトラ cat 1 c83 fed 211 6 f 1 lt.15 bw.42
ジャコウジカ deer .58 654 876 543 5 f 3 ht6 hl.16 sl-.1
マラルジカ deer 1.4 865 ba9 654 0 f 20 ht4 hl.95
シベリアノロ deer .8 a85 eed 853 0 fg 16 ht4 hl.32
クロテン wea .2 432 a86 211 0 f 2 tl.7 tw.2
ヤクート馬 eq 1.35 bba ccb 998 11 cF 26 bw.44 lt.11
@ca
サイガ ante .72 ca8 fed b97 0 gd 110 sn1 hs.4 hl.35
モウコノウマ eq 1.3 b86 edc 432 9 gd 20
モウコガゼル ante .7 c95 fed a75 0 g 120 hl.25
フタコブラクダ cam 1.8 864 975 543 0 dF 26 hump.24 hz.36
クーラン eq 1.2 b96 eed 876 9 d 34 ear.2
アルガリ shp 1.2 a86 edc 865 0 m 24 ht3 hl.75 run14 lt.09
コサックギツネ dog .3 ba8 edc a97 0 g 3 tw.24 tl.9
マヌルネコ cat .3 998 ba9 443 6 dm 1 lt.14 bw.5 hs.42
タルバガン rod .26 b97 ca8 543 0 g 34 tl.4 tw.14
オオミミトビネズミ rab .1 b97 eed a86 0 d 10 ear1 tl2 tw.05
アネハヅル wad .75 9aa aab 222 8 g 70
モンゴル馬 eq 1.3 854 a75 321 0 F 60
カシミヤヤギ goat .62 eee fff cba 11 F 60
脂尾羊 shp .7 fff fff 211 11 F 110 tw.34 tl.2
@hm
ヤク bov 1.6 211 332 211 0 mcF 34 mane1 hl.5 hump.14 hz.74 tw.2 bd.68
チルー ante .82 ca8 fff 332 0 mc 60 hl.85
キャン eq 1.35 a64 eed dcb 8 mg 30 ear.17
バーラル goat .85 99a eee 443 9 m 40 ht2 hl.5
ヒマラヤタール goat .9 743 854 432 0 m 18 mane1 hl.3
マーコール goat 1 a97 dcb 765 0 m 14 ht7 hl.9
ユキヒョウ cat .6 bbb eee 333 2 mc 1 tl1.15 tw.13
ターキン bov 1.2 c95 b84 543 0 mf 16 hl.3 hs.46
チベットスナギツネ dog .3 b85 aab a75 8 mg 2 hs.52 tw.2
レッサーパンダ wea .32 b42 211 211 7 f 3 tw.24 tl1
ナキウサギ rab .1 a86 cba 976 0 m 30 ear.2
オグロヅル wad .9 ccc ddd 111 8 mw 26
インドガン duk .4 bbb ddd 332 6 mw 50
ニジキジ fow .36 238 a42 385 0 mf 5
@in
インドゾウ ele 2.6 887 a98 776 0 fw 14 ear.34 hl.3
インドサイ rhi 1.75 887 a98 776 10 gw 3 hl.18
ベンガルトラ cat 1 d83 fff 211 6 f 1 lt.15
アジアライオン cat 1 b95 dca a84 0 g 6 mane1.7
ニルガイ ante 1.35 778 aab 445 0 g 16 hl.14 sl.12 mane.5
ブラックバック ante .8 322 fff 432 0 g 50 ht7 hl.8
アクシスジカ deer .85 b63 fff 953 5 fg 50 ht4 hl.75
サンバー deer 1.35 654 765 543 0 f 8 ht4 hl.65
ガウル bov 1.85 211 322 dca 0 f 14 hump.16 hz.7 hl.32
チンカラ ante .62 c84 fed a63 0 d 10 hl.4
ナマケグマ bear .8 211 322 a98 0 f 2 mane1
ドール dog .52 b53 dba 432 0 f 12 tw.16
ハヌマンラングール mon .6 bba ddc 222 8 fF 34 tl1.4
アカゲザル mon .45 a85 cb9 b76 0 fF 40 tl.45
インドクジャク fow .45 14a 253 143 0 fgF 9 tl2.8 tw.42 nl.5
オオヅル wad 1.15 aab ccc c32 0 w 6
インドガビアル croc .4 775 bb9 664 10 w 6 hs1.7 sn.15
インドホシガメ tor .16 332 dc6 875 3 d 4
聖なる牛 bov 1.35 ddd eee 998 0 F 16 hump.2 hz.74 hl.42
スイギュウ bov 1.4 333 443 222 0 Fw 26 ht3 hl.6
ジャムナパリヤギ goat .8 eed fff a74 4 F 24 ear.45
@se
アジアゾウ ele 2.5 887 a98 776 0 f 14 ear.34 hl.25
オランウータン ape .85 b52 c63 332 0 f 4 bw.6 mane1
テングザル mon .6 b63 cba 987 0 fw 14 sn1 tl1.2
カニクイザル mon .4 987 cba 876 0 fw 40 tl1.2
フクロテナガザル ape .55 111 222 443 0 f 4 bw.42 lt.12
マレーバク pig 1 222 eee 222 7 fw 2 ear.13 sn.3 hs.5 tl.05
マレーグマ bear .65 211 322 c95 0 f 1
スマトラサイ rhi 1.3 754 865 643 12 f 2 hl.14
バンテン bov 1.55 743 eee eee 0 f 14 hl.32
ボルネオヤマアラシ rod .3 332 eee 221 9 f 4 tl.3 tw.2 fl1
ジャワマメジカ deer .28 953 eed a64 0 f 4 bd.52 hs.4
ホエジカ deer .52 b63 dba 953 0 f 4 ht1 hl.25
ビントロング wea .32 332 443 554 0 f 1 tl1 tw.22
マレーセンザンコウ arm .24 875 ba8 765 10 f 2 tl1.3 tw.32
コモドオオトカゲ liz .4 554 665 443 10 dg 6 lt.2 hs.62
イリエワニ croc .6 553 aa8 442 10 w 5
ミズオオトカゲ liz .25 332 cb7 443 2 w 5
セイラン fow .4 853 a64 632 5 f 3 tl2.4
セキショクヤケイ fow .28 c42 332 142 0 fF 14 tl.7
シャムワニ croc .45 675 bba 564 10 w 4
水田の水牛 bov 1.35 443 a87 333 0 F 24 ht3 hl.65
バリ牛 bov 1.2 a63 eee eee 0 F 20 hl.18
アヒル duk .24 fff fff e92 0 F 60 nl.6
@cn
ジャイアントパンダ bear .8 fff fff 111 7 fm 3 ear.13
キンシコウ mon .55 c73 da5 9ab 0 fm 24 tl1
シフゾウ deer 1.2 a75 ca8 543 0 w 26 ht4 hl.8 tl.45
キョン deer .45 a63 dba 543 0 f 6 ht1 hl.15
ニホンジカ（台湾系） deer .85 b63 fff 953 5 f 20 ht4 hl.6
ゴーラル goat .68 876 ba9 543 9 m 8 hl.16
タヌキ dog .32 654 987 211 7 fF 4 bw.5 bd.6 tw.22 tl.5
ヨウスコウワニ croc .3 443 aa8 332 10 w 4 hs1
トキ wad .5 fdd fcc c43 0 w 16 sn.1
タンチョウ wad .95 fff fff 111 8 w 26
キンケイ fow .3 c22 da2 283 0 f 6 tl2
家豚（太湖） pig .75 443 554 332 0 F 26 ear.32
黄牛 bov 1.25 b84 ca6 a73 0 F 18 hl.18
@jp
ニホンジカ deer .85 a64 fff 853 5 fgF 46 ht4 hl.6
ニホンザル mon .5 987 ba9 c65 0 fmF 34 tl.08 fl0
ニホンカモシカ goat .75 776 bba 443 0 mf 4 hl.14 mane.7
ツキノワグマ bear .75 111 222 fff 0 f 2 ear.17
ホンドタヌキ dog .32 765 a98 211 7 fgF 5 bw.5 bd.6 tw.22 tl.45
ホンドギツネ dog .38 c74 fff 432 0 fgF 3 tw.24 tl.95 ear.25
ニホンイノシシ pig .75 543 765 432 12 f 14
ニホンアナグマ wea .25 987 ba9 432 7 f 3 tl.3 bw.6 bd.62
ホンドテン wea .2 da4 eb6 432 0 f 2 tw.18
ニホンリス rod .13 854 fff 743 0 f 5 tl1.5 tw.3 ta-1 ear.22
トウホクノウサギ rab .3 975 edc 865 0 fg 8 ear.55
キジ fow .3 142 263 b32 0 gF 10 tl1.4
アオサギ wad .65 99a eee 543 8 wF 8
コハクチョウ duk .5 fff fff 332 0 w 60 nl.95 nw.13
カルガモ duk .22 765 ba9 e84 0 wF 30
黒毛和牛 bov 1.3 111 211 111 0 F 22 hl.14
木曽馬 eq 1.3 853 964 211 0 F 8 bw.42
@hk
エゾシカ deer 1 865 ba9 654 5 fgF 60 ht4 hl.75
エゾヒグマ bear 1.1 432 643 322 0 f 2 hump.1
キタキツネ dog .4 c63 fff 211 0 fgF 4 tw.24 tl.95 ear.25
エゾタヌキ dog .34 876 ba9 211 7 f 4 bw.52 bd.6 tw.24
エゾユキウサギ rab .32 eee fff 332 0 cg 9 ear.5
エゾリス rod .15 643 fff 532 0 f 6 tl1.5 tw.3 ta-1 ear.32
北海道のタンチョウ wad .95 fff fff 111 8 wg 34
どさんこ馬 eq 1.3 975 a86 322 0 F 18 bw.42
@am
アメリカバイソン bov 1.8 432 754 211 0 gF 80 hump.24 hz.8 mane1 hl.18 hs.46 fl2
プロングホーン ante .9 b74 fff 432 8 gd 50 hl.3 run26
オジロジカ deer .95 a75 eed 965 0 fgF 16 ht4 hl.5 tl.26 tw.14
ミュールジカ deer 1 987 dcb 876 0 fdm 20 ht4 hl.65 ear.3
ワピチ deer 1.45 b96 ca8 432 8 fgm 50 ht4 hl.95
アメリカヘラジカ deer 2 432 543 876 0 fw 3 ht8 hl.65 hs.42 sn.75 hump.1 hz.78
ビッグホーン shp .95 976 eed 865 0 m 24 ht3 hl.8 lt.09 run13
シロイワヤギ goat 1 fff ffe eed 11 mc 16 hl.2 hump.1 hz.7
ハイイログマ bear 1.2 754 a86 543 0 fgm 2 hump.14
アメリカクロクマ bear .85 211 322 a75 0 f 3
コヨーテ dog .58 987 cba a75 9 gd 5 tw.16 ear.24
ハイイロオオカミ dog .82 998 ccb 776 9 f 10 tw.16
ピューマ cat .75 b85 eda a74 0 fmd 1 tl.95
ボブキャット cat .5 b86 edc 432 2 fd 1 tl.2 ear.17
アライグマ dog .3 887 aa9 221 6 fF 5 tw.18 bw.5 bd.58
スカンク wea .18 111 fff 111 9 fgF 3 tw.32 ta-.6
オポッサム rod .24 aa9 ccc 332 0 fF 3 tl1.1 tw.06 sn.3
ココノオビアルマジロ arm .2 987 ba9 876 6 gf 3
オグロプレーリードッグ rod .2 b96 dba a85 0 g 60 sl.3 tl.3
オグロジャックウサギ rab .34 a97 dcb 332 0 gd 12 ear.95
シマスカンク wea .2 111 fff 111 9 fg 3 tw.34 ta-.6
アメリカビーバー rod .35 643 854 332 0 w 6 tl.8 tw.34 ta.2
シチメンチョウ fow .5 432 643 a44 6 fgF 24 bd.72 bw.62 tl.6 tw.55
カナダガン duk .45 987 dcb 111 0 wF 60 nl.7
カナダヅル wad .85 aa9 bba a43 0 w 80
カリフォルニアコンドル rap .6 111 222 c64 0 dm 5 wing1.9
ミシシッピワニ croc .5 333 887 222 10 w 9 sn.75
アメリカドクトカゲ liz .12 211 e85 211 4 d 2 tl1.4 tw.4
サバクゴファーガメ tor .2 875 a97 764 10 d 3
ムスタング eq 1.45 743 854 211 0 gd 34
アパルーサ馬 eq 1.5 854 eee 432 4 F 14
テキサスロングホーン bov 1.4 b63 eed a52 4 F 22 hl1
アンガス牛 bov 1.35 111 222 111 0 F 50 ht0
ヘレフォード牛 bov 1.35 a42 fff fff 0 F 40 hl.12
@tn
カリブー deer 1.15 876 ddc 654 0 cg 130 ht4 hl.95 mane.6
グリーンランドのジャコウウシ bov 1.3 321 432 ba9 0 c 26 hl.34 mane1 bd.72 fl2
ドールシープ shp .95 fff fff cba 0 m 26 ht3 hl.75 lt.09
北極のオオカミ dog .8 eee fff ddd 0 c 7 tw.16
ホッキョクノウサギ rab .4 fff fff 222 0 c 60 ear.4
ハクガン duk .4 fff fff 222 0 cw 130
北の白いクマ bear 1.45 eed ffe ddc 0 cw 2 nl.36 hump0
ワモンアザラシ sea .45 776 bbb 554 5 cw 26
@mx
ジャガー cat .72 c84 fed 211 2 f 1 lt.16 bw.44
ハナグマ wea .3 743 a75 322 0 f 22 tl1 ta-1.1 sn.25
クビワペッカリー pig .5 554 665 998 9 fd 18
ベアードバク pig 1.1 432 765 543 0 fw 2 sn.3 hs.5 tl.05
ジェフロイクモザル mon .5 853 b96 211 0 f 16 tl1.5
グリーンイグアナ liz .16 6a4 8b6 575 6 fw 12 mane1
ツナギトゲオイグアナ liz .16 776 998 443 6 dF 12
ヒョウモンシチメンチョウ fow .45 256 385 b52 5 f 9 bd.7 tl.7 tw.5
アメリカワニ croc .5 776 bb9 665 10 w 6
ベニイロフラミンゴ wad .85 f65 f87 e54 0 w 110 nl.75
ブロケットジカ deer .65 953 b75 842 0 f 3 ht1 hl.12
@so
カピバラ rod .55 964 a75 854 0 wgF 40
アメリカバク pig 1 543 654 876 0 fw 2 sn.3 hs.5 tl.05 mane.7
オオアリクイ bear .62 443 332 ccb 9 g 2 hs.85 sn.12 nl.2 tl1.1 tw.4 ta.5 hump0 lt.16
ミツオビアルマジロ arm .18 a85 ba8 875 10 g 3 tl.2
オオアルマジロ arm .4 665 ba9 554 6 g 1
タテガミオオカミ dog .88 c62 d85 211 0 g 2 lt.07 bd.34 ear.28 nl.45
ジャガーネコ cat .32 b84 edb 321 2 f 1
クチジロペッカリー pig .55 332 443 eee 0 f 60
アグーチ rod .28 a53 b74 843 0 f 6 bl1.3
パカ rod .32 642 fff 743 5 f 2
ホウカンチョウ fow .5 111 fff da3 0 f 4
ショウジョウトキ wad .4 e21 f32 d43 0 w 70 sn.1
ズグロハゲコウ wad 1.05 fff fff 211 8 w 12 hs.34
アカアシガメ tor .24 332 a64 c42 10 f 3
メガネカイマン croc .32 664 aa8 553 10 w 34 hs1.1
オオカワウソ wea .32 532 dc9 432 0 w 7 tw.18
ネロール牛 bov 1.4 eee fff ccc 0 F 60 hump.18 hz.74 hl.16
ウアカリ mon .4 b73 c84 d32 0 f 14 tl.15
リスザル mon .24 cb4 eec da5 0 f 34 tl1.4
@an
ビクーニャ lla .85 c85 fff b74 0 m 30 bw.32 lt.07
リャマ lla 1.1 eed fff 865 4 mF 34
アルパカ lla .85 864 975 754 11 mF 46 bw.5
グアナコ lla 1.05 b74 fed 776 0 mgd 40 bw.34 lt.08
メガネグマ bear .75 211 322 eda 0 f 2
アンデスギツネ dog .42 a86 cba b63 0 m 2 tw.2
ビスカチャ rab .28 998 dcb 776 0 m 24 ear.35 tl.9 tw.12
チンチラ rod .15 aab ccd 99a 0 m 18 ear.3 tl.6 tw.18
ゲマルジカ deer .8 a86 cba 654 0 m 5 ht4 hl.3
アンデスコンドル rap .7 111 eee c98 8 m 4 wing1.9
アンデスフラミンゴ wad .85 fbc fdd dc5 0 mw 90 nl.75
アンデスガン duk .5 fff fff 222 8 mw 12
テンジクネズミ rod .1 b63 fff 432 4 mF 20 tl0
@pa
レア bst .9 998 ccb 776 0 gF 26
マーラ rab .42 987 fff 865 8 gd 18 ear.3 lt.1
パンパスジカ deer .72 b85 fed 964 0 g 16 ht4 hl.4
ピチアルマジロ arm .14 543 a98 654 6 d 4 tl.5
マゼランペンギン pen .6 222 fff 222 0 w 130
オウサマペンギン pen .85 556 fff e92 0 cw 150
ミナミゾウアザラシ sea 1.1 765 876 654 0 w 24
オタリア sea .7 854 a75 743 0 w 36 mane1.4
クリオージョ馬 eq 1.45 a75 b86 322 0 F 40
パタゴニアの羊 shp .7 edd fff cba 11 F 130
パンパスギツネ dog .38 998 cba b85 0 g 2 tw.2
@au
アカカンガルー kan .95 b64 edc 954 0 gd 44
オオカンガルー kan .9 998 ddc 665 0 gfF 50
ワラビー kan .5 876 cba 543 0 f 20
クアッカワラビー kan .3 875 a97 764 0 gF 26 tl.7
キノボリカンガルー kan .5 843 db7 a64 0 f 3 lt.16
ウォンバット rod .35 876 987 765 0 gf 5 bw.72 bd.78
コアラ bear .4 aab eee 443 0 f 4 ear.24 tl0 hs.5 sn.7 hump0 run3
タスマニアデビル bear .3 111 fff c65 9 f 4 tl.7 hump0
ハリモグラ arm .18 432 ca7 543 12 fg 2 sn.12 tl.05
カモノハシ rod .12 543 a86 332 0 w 2 tl.9 tw.3 sn1 ta.1
ディンゴ dog .55 c85 fed eda 0 gd 6 ear.22
エミュー bst .95 654 876 345 12 gdF 22
ヒクイドリ bst 1 111 222 25b 0 f 2 nl.6 ht1 hl.1
コクチョウ duk .52 222 333 d33 0 w 40 nl1 nw.12
カササギガン duk .4 111 fff e93 8 w 70
エリマキトカゲ liz .12 a75 ba8 864 6 dg 4 mane2.4
ゴアナ liz .22 665 dc7 554 5 dg 3
アオジタトカゲ liz .09 998 cba 765 6 gF 3 tl1.4 bw1
オーストラリアワニ croc .6 554 aa8 443 10 w 7
野生のラクダ cam 1.75 b85 ca7 964 0 d 34
オーストラリアメリノ shp .72 eed fff dcb 11 F 160
牧牛 bov 1.35 842 953 742 0 F 50 hl.12
ブルーのヒツジ犬 dog .5 667 998 b85 12 F 2
@nz
ニュージーランドの羊 shp .7 fff fff 332 11 F 200
キーウィ fow .28 654 765 ba8 12 f 5 tl0 sn.08 hs.5 wing.1 fl4
タカヘ fow .4 239 34b d32 0 g 5 wing.3 fl4 run5
アカシカ（牧場） deer 1.15 854 a86 643 0 Fg 60 ht4 hl.7
ヒマラヤタール（野生化） goat .9 743 854 432 0 m 18 mane1
ムカシトカゲ liz .1 775 998 664 5 f 4 mane1
キガシラペンギン pen .6 345 fff eb4 0 w 26
ニュージーランドアシカ sea .7 443 665 332 0 w 12
@aq
コウテイペンギン pen 1.05 334 fff eb3 0 cw 260
アデリーペンギン pen .6 222 fff 222 0 cw 260
ジェンツーペンギン pen .65 222 fff e63 0 cw 140
ウェッデルアザラシ sea .75 667 999 445 5 cw 18
@gl
ガラパゴスゾウガメ tor .85 554 665 443 10 gf 9
ガラパゴスリクイグアナ liz .22 da4 c85 b73 0 d 20 mane1
ウミイグアナ liz .2 333 844 222 0 w 60 mane1
ガラパゴスアシカ sea .55 865 a87 754 0 w 34
アオアシカツオドリ duk .32 765 fff 4ad 0 w 40
@*
野ウサギ rab .25 a86 ddc 975 0 gf 16
野鳥の群れ fow .14 765 cba 654 0 gfF 40 tl.5
山羊 goat .7 ddd fff 876 0 F 26
牧場の羊 shp .7 eee fff 554 11 F 60
乳牛 bov 1.4 fff 321 eee 4 F 26 hl.1
放牧の馬 eq 1.5 743 854 211 0 F 14
イエネコ cat .25 b85 fff 654 6 F 5 tl1 hs.42 ear.14
牧羊犬 dog .5 211 fff c95 4 F 2 tw.15
`;
const hex = c => [0, 1, 2].map(i => (parseInt(c[i], 16) / 15) ** 2.1), kv = s => Object.fromEntries([...s.matchAll(/([a-z]+)(-?[\d.]+)/g)].map(m => [m[1], +m[2]]));
export const SP = []; let zone = '';
for (const l of T.trim().split('\n')) {
  if (l[0] === '@') { zone = l.slice(1); continue; } const [, name, plan, H, a, b, c, pat, hab, n, ex = ''] = l.match(/^(\S+) (\w+) (\S+) (\w{3}) (\w{3}) (\w{3}) (\d+) (\w+) (\d+) ?(.*)$/);
  SP.push({ id: SP.length, name, zone, plan, H: +H, c: [hex(a), hex(b), hex(c)], pat: +pat, hab, n: +n, ...{ ear: 0, et: 0, ht: 0, hl: 0, legs: 4, sl: 0, hump: 0, hz: .5, mane: 0, trk: 0, wing: 0, shell: 0, gt: 0, fl: 0 }, ...kv(PLAN[plan]), ...kv(ex) });
}
export const NT = 9, spData = () => { // 種ごとの設計図を 1 行ずつ並べた表。GPU がこれを読んで体を作る
  const D = new Float32Array(SP.length * NT * 4); SP.forEach((s, i) => D.set([s.H, s.bl, s.bw, s.bd, s.nl, s.na, s.nw, s.hs, s.sn, s.ear, s.et, s.ht, s.hl, s.tl || 0, s.tw || 0, s.ta || 0, s.lt, s.legs, s.sl, s.hump, s.hz, s.mane, s.trk, s.wing, ...s.c[0], s.pat, ...s.c[1], s.shell, ...s.c[2], s.gt], i * NT * 4)); return D;
};
// その場所にいる動物の「区」。範囲が重なる所では、両方の動物がいる
const Z = [['aq', -90, -60, -180, 180], ['au', -44, -10, 112, 154], ['nz', -48, -34, 166, 179], ['mg', -26, -11, 43, 51], ['af', -35, 15, -18, 43], ['af', -5, 13, 40, 52], ['cf', -6, 6, 8, 31], ['na', 15, 36, -18, 62], ['eu', 36, 60, -12, 45], ['nd', 60, 82, -25, 180], ['si', 49, 68, 60, 142], ['ca', 37, 55, 45, 120], ['hm', 27, 38, 73, 103], ['in', 5, 31, 67, 92], ['cn', 21, 43, 103, 123], ['jp', 24, 41.4, 129, 143], ['hk', 41.4, 46, 139.3, 149], ['se', -11, 22, 93, 130], ['am', 26, 60, -168, -52], ['tn', 58, 84, -170, -18], ['mx', 7, 26, -115, -59], ['so', -36, 11, -78, -34], ['an', -40, 10, -80, -65], ['pa', -56, -33, -76, -44], ['gl', -2, 2, -92.5, -89]];
export const zones = (a, o) => { const s = Z.filter(z => a >= z[1] && a <= z[2] && o >= z[3] && o <= z[4]).map(z => z[0]); if (s.includes('mg') || s.includes('gl')) return s.filter(z => z === 'mg' || z === 'gl'); return s; };
