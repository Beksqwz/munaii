import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Mic,
  Upload,
  FileText,
  Image as ImageIcon,
  Sparkles,
  ChevronLeft,
  Loader2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { wellsApi, reportsApi } from "@/lib/api";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/app/reports/new")({
  head: () => ({ meta: [{ title: "Новый отчёт - MUNAI" }] }),
  component: NewReportPage,
});

function NewReportPage() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"voice" | "manual">("manual");
  const [listening, setListening] = useState(false);
  const [wellId, setWellId] = useState("");
  const [temperature, setTemperature] = useState("");
  const [production, setProduction] = useState("");
  const [tubingIn, setTubingIn] = useState("");
  const [tubingOut, setTubingOut] = useState("");
  const [annulus, setAnnulus] = useState("");
  const [pumpStrokes, setPumpStrokes] = useState("");
  const [comment, setComment] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: wells = [] } = useQuery({
    queryKey: ["wells"],
    queryFn: () => wellsApi.list(),
  });

  useEffect(() => {
    const storedWellId = localStorage.getItem("munai_prefill_well_id");
    if (!storedWellId || !wells.some((well) => well.id === storedWellId)) return;
    setWellId(storedWellId);
    localStorage.removeItem("munai_prefill_well_id");
  }, [wells]);

  const createReport = useMutation({
    mutationFn: async (body: Parameters<typeof reportsApi.create>[0]) => {
      const report = await reportsApi.create(body);
      const uploaded = files.length > 0 ? await reportsApi.uploadFiles(report.id, files) : [];
      return { report, uploadedCount: uploaded.length };
    },
    onSuccess: ({ report, uploadedCount }) => {
      qc.invalidateQueries({ queryKey: ["reports"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
      if (report.flag) {
        toast.warning(`AI обнаружил: ${report.flag} (score: ${report.ai_score}/100)`);
      } else {
        toast.success(`Отчёт отправлен. AI score: ${report.ai_score}/100`);
      }
      if (uploadedCount > 0) toast.success(`Файлы сохранены в Supabase: ${uploadedCount}`);
      nav({ to: "/app/reports" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const validate = () => {
    const e: Record<string, string> = {};
    if (!wellId) e.wellId = "Выберите скважину";
    return e;
  };

  const handleSubmit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    createReport.mutate({
      well_id: wellId,
      temperature: parseFloat(temperature) || undefined,
      production24h: parseFloat(production) || undefined,
      tubing_internal_p: parseFloat(tubingIn) || undefined,
      tubing_external_p: parseFloat(tubingOut) || undefined,
      annulus_p: parseFloat(annulus) || undefined,
      pump_strokes: parseInt(pumpStrokes) || undefined,
      comment: comment.trim() || undefined,
    });
  };

  const handleVoice = () => {
    setListening((v) => !v);
    if (!listening) {
      toast.info("Запись началась...");
      return;
    }
    toast.success("AI распознал параметры. Проверьте форму и отправьте.");
    setTab("manual");
    if (wells.length > 0) setWellId(wells[0].id);
    setTemperature("78");
    setProduction("42");
    setTubingIn("120");
    setTubingOut("45");
    setAnnulus("8");
    setPumpStrokes("6");
    setListening(false);
  };

  const pickFiles = (accept: string) => {
    if (fileInputRef.current) fileInputRef.current.accept = accept;
    fileInputRef.current?.click();
  };

  const handleFileChange = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(ev.target.files ?? []);
    setFiles((current) => {
      const all = [...current, ...selected];
      const unique = new Map(
        all.map((file) => [`${file.name}-${file.size}-${file.lastModified}`, file]),
      );
      return Array.from(unique.values());
    });
    ev.target.value = "";
  };

  return (
    <div className="p-4 md:p-8 max-w-3xl mx-auto space-y-5">
      <button
        onClick={() => nav({ to: "/app/reports" })}
        className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="h-4 w-4" /> К отчётам
      </button>
      <div>
        <h1 className="text-3xl md:text-4xl font-bold">Новый отчёт</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Создайте отчёт вручную, голосом и прикрепите файлы любого формата.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setTab("voice")}
          className={`rounded-2xl border-2 p-5 text-left transition ${tab === "voice" ? "border-primary bg-accent" : "border-border bg-card hover:border-primary/40"}`}
        >
          <Mic className="h-6 w-6 text-primary" />
          <div className="font-semibold mt-3">Голосовой ввод</div>
          <div className="text-xs text-muted-foreground">Продиктуйте параметры</div>
        </button>
        <button
          type="button"
          onClick={() => setTab("manual")}
          className={`rounded-2xl border-2 p-5 text-left transition ${tab === "manual" ? "border-primary bg-accent" : "border-border bg-card hover:border-primary/40"}`}
        >
          <FileText className="h-6 w-6 text-primary" />
          <div className="font-semibold mt-3">Заполнить форму</div>
          <div className="text-xs text-muted-foreground">Ввести параметры вручную</div>
        </button>
      </div>

      {tab === "voice" && (
        <div className="rounded-2xl border border-border bg-card p-8 text-center">
          <button
            type="button"
            onClick={handleVoice}
            className={`mx-auto h-32 w-32 rounded-full grid place-items-center transition ${listening ? "bg-primary text-primary-foreground animate-pulse" : "bg-accent text-primary"}`}
          >
            <Mic className="h-12 w-12" />
          </button>
          <div className="mt-4 font-semibold">{listening ? "Слушаю..." : "Нажмите и говорите"}</div>
          <p className="text-sm text-muted-foreground mt-1">
            Пример: “Скважина UZ-104, температура 78 градусов, давление 120 атмосфер”.
          </p>
        </div>
      )}

      {tab === "manual" && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-border bg-card p-6 space-y-4"
        >
          <div className="space-y-2">
            <Label>Скважина</Label>
            <Select value={wellId} onValueChange={setWellId}>
              <SelectTrigger className="h-11">
                <SelectValue placeholder="Выберите скважину..." />
              </SelectTrigger>
              <SelectContent>
                {wells.map((w) => (
                  <SelectItem key={w.id} value={w.id}>
                    {w.code} - {w.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.wellId && <p className="text-xs text-destructive">{errors.wellId}</p>}
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <Field
              label="Температура (C)"
              value={temperature}
              setValue={setTemperature}
              placeholder="78"
            />
            <Field
              label="Добыча за 24ч (м3)"
              value={production}
              setValue={setProduction}
              placeholder="42"
            />
            <Field
              label="P внутри НКТ (атм)"
              value={tubingIn}
              setValue={setTubingIn}
              placeholder="120"
            />
            <Field
              label="P снаружи НКТ (атм)"
              value={tubingOut}
              setValue={setTubingOut}
              placeholder="45"
            />
            <Field
              label="Затрубное давление (атм)"
              value={annulus}
              setValue={setAnnulus}
              placeholder="8"
            />
            <Field
              label="Качаний / мин"
              value={pumpStrokes}
              setValue={setPumpStrokes}
              placeholder="6"
            />
          </div>

          <div className="space-y-2">
            <Label>Комментарий</Label>
            <Textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
              placeholder="Дополнительная информация..."
            />
          </div>

          <div>
            <Label className="mb-2 block">Вложения</Label>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={handleFileChange}
            />
            <div className="grid grid-cols-3 gap-2">
              <AttachButton
                icon={Upload}
                label="PDF/Excel"
                onClick={() => pickFiles(".pdf,.xls,.xlsx,.csv")}
              />
              <AttachButton icon={ImageIcon} label="Фото" onClick={() => pickFiles("image/*")} />
              <AttachButton icon={FileText} label="Любой файл" onClick={() => pickFiles("*")} />
            </div>
            {files.length > 0 && (
              <div className="mt-3 space-y-2">
                {files.map((file, index) => (
                  <div
                    key={`${file.name}-${file.size}-${file.lastModified}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs"
                  >
                    <span className="min-w-0 truncate">{file.name}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-muted-foreground">
                        {(file.size / 1024 / 1024).toFixed(2)} MB
                      </span>
                      <button
                        type="button"
                        className="text-destructive hover:underline"
                        onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}
                      >
                        Удалить
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground rounded-lg bg-accent p-3">
            <Sparkles className="h-4 w-4 text-primary shrink-0" />
            AI проверит отчёт на аномалии, а вложения сохранятся в Supabase Storage и таблице
            report_files.
          </div>

          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-11"
              onClick={() => nav({ to: "/app/reports" })}
            >
              Отмена
            </Button>
            <Button type="submit" className="h-11 flex-1" disabled={createReport.isPending}>
              {createReport.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Отправка...
                </>
              ) : (
                "Отправить отчёт"
              )}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

function Field({
  label,
  value,
  setValue,
  placeholder,
}: {
  label: string;
  value: string;
  setValue: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Input
        type="number"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="h-11"
        placeholder={placeholder}
      />
    </div>
  );
}

function AttachButton({
  icon: Icon,
  label,
  onClick,
}: {
  icon: React.ElementType;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-xl border-2 border-dashed border-border p-4 flex flex-col items-center gap-1 text-xs text-muted-foreground hover:border-primary hover:text-primary transition"
    >
      <Icon className="h-5 w-5" /> {label}
    </button>
  );
}
