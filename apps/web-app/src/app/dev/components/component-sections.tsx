"use client";

import { AlertTriangle, ChartLine, Check, ChevronDown, ChevronUp, Copy, Download, Inbox, MoreHorizontal, PanelRight, Plus, Table2, Trash2 } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { DeprecatedBadge, DeprecatedMark } from "@/components/deprecated-mark";
import { InfoNote } from "@/components/info-note";
import { TagChip, TagChips } from "@/components/tags/tag-chip";
import { Badge } from "@/components/ui/badge";
import { BrandMark } from "@/components/ui/brand-mark";
import { Button, buttonVariants } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { CellLink } from "@/components/ui/cell-link";
import { CHART_TICK_FONT, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuLinkItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { FirstScanCta } from "@/components/ui/first-scan-cta";
import { Input } from "@/components/ui/input";
import { LoadError } from "@/components/ui/load-error";
import { NoMatches } from "@/components/ui/no-matches";
import { PageHeader } from "@/components/ui/page-header";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { SearchInput } from "@/components/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SeparatorDot } from "@/components/ui/separator-dot";
import { ariaSort, SortButton, sortRows, useSort } from "@/components/ui/sortable";
import { SwapIcon } from "@/components/ui/swap-icon";
import { Switcher } from "@/components/ui/switcher";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowButton } from "@/components/ui/table";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Toggle } from "@/components/ui/toggle";
import { cn } from "@/lib/utils";

const HERE = "/dev/components";
const LONG = "@example/a-package-with-a-very-long-name/AComponentWithAnEvenLongerNameThanItsPackage";
const noop = () => {};

/** One component's name over its samples. */
function Sample({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-2">
      <p className="text-label text-muted-foreground">{name}</p>
      {children}
    </div>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}

function PageHeaders() {
  return (
    <>
      <Sample name="PageHeader">
        <PageHeader title="Repos" meta={<><span>12 repos</span><span>48 scans</span></>} actions={<Button>New chart</Button>} />
      </Sample>
      <Sample name="PageHeader with everything">
        <PageHeader
          crumbs={[{ href: "/packages", label: "Packages" }, { href: HERE, label: "@example/ui" }]}
          title="Button"
          chips={<DeprecatedBadge />}
          actions={<><Button variant="outline">Edit</Button><Button variant="ghost" size="icon" aria-label="More"><MoreHorizontal aria-hidden /></Button></>}
          belowTitle={<p className="text-sm text-muted-foreground">Below the title</p>}
          meta={<><span>From @example/ui</span><span>1,204 uses</span></>}
          warnings={<span className="inline-flex items-center gap-1 text-status-warn-text"><AlertTriangle aria-hidden className="size-3.5 text-status-warn" />3 deprecated</span>}
        />
      </Sample>
      <Sample name="PageHeader with a long title">
        <PageHeader crumbs={[{ href: HERE, label: "Components" }]} title={LONG} actions={<Button variant="outline">Edit</Button>} />
      </Sample>
    </>
  );
}

const BUTTON_VARIANTS = ["default", "outline", "ghost", "destructive", "link"] as const;

function Buttons() {
  return (
    <>
      {BUTTON_VARIANTS.map((variant) => (
        <Sample key={variant} name={`Button ${variant}`}>
          <Row>
            <Button variant={variant}>Save</Button>
            <Button variant={variant}><Plus aria-hidden />Add</Button>
            <Button variant={variant} size="icon" aria-label="Add"><Plus aria-hidden /></Button>
            <Button variant={variant} size="xs"><Plus aria-hidden />Add</Button>
            <Button variant={variant} size="icon-xs" aria-label="Add"><Plus aria-hidden /></Button>
            <Button variant={variant} disabled>Disabled</Button>
            <Button variant={variant} aria-invalid>Invalid</Button>
          </Row>
        </Sample>
      ))}
      <Sample name="buttonVariants on a link">
        <Link href={HERE} className={cn(buttonVariants({ variant: "outline" }))}>New chart</Link>
      </Sample>
      <Sample name="ButtonGroup">
        <ButtonGroup>
          <Button variant="outline" size="icon" aria-label="Previous"><ChevronUp aria-hidden /></Button>
          <Button variant="outline">3 Nov</Button>
          <Button variant="outline" size="icon" aria-label="Next" disabled><ChevronDown aria-hidden /></Button>
        </ButtonGroup>
      </Sample>
    </>
  );
}

function Switchers() {
  const [range, setRange] = useState("90d");
  const [type, setType] = useState("lines");
  const ranges = [{ value: "30d", label: "30 days" }, { value: "90d", label: "90 days" }, { value: "all", label: "All" }];
  return (
    <>
      <Sample name="Switcher">
        <Switcher aria-label="Range" value={range} onValueChange={setRange} options={ranges} />
      </Sample>
      <Sample name="Switcher with icons and a disabled option">
        <Switcher
          aria-label="Type"
          value={type}
          onValueChange={setType}
          options={[{ value: "lines", label: "Lines", icon: <ChartLine aria-hidden /> }, { value: "table", label: "Table", icon: <Table2 aria-hidden /> }, { value: "none", label: "None", disabled: true }]}
        />
      </Sample>
      <Sample name="Switcher at full width">
        <Switcher aria-label="Range" value={range} onValueChange={setRange} options={ranges} className="w-full" />
      </Sample>
    </>
  );
}

const REPOS = ["example/web", "example/docs", LONG];

function Selects() {
  return (
    <>
      {[{ name: "Select", value: "example/web" }, { name: "Select with long text", value: LONG }, { name: "Select, disabled", value: "example/web", disabled: true }].map(({ name, value, disabled = false }) => (
        <Sample key={name} name={name}>
          <Select defaultValue={value} disabled={disabled}>
            <SelectTrigger aria-label="Repo" className="max-w-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {REPOS.map((repo) => <SelectItem key={repo} value={repo}>{repo}</SelectItem>)}
              <SelectItem value="none" disabled>No scans yet</SelectItem>
            </SelectContent>
          </Select>
        </Sample>
      ))}
    </>
  );
}

const CHECKBOXES = [
  { label: "Off" },
  { label: "On", defaultChecked: true },
  { label: "Disabled", disabled: true },
  { label: "Disabled, on", disabled: true, defaultChecked: true },
  { label: "Invalid", "aria-invalid": true },
];

function Checkboxes() {
  return (
    <Sample name="Checkbox">
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {CHECKBOXES.map(({ label, ...props }) => (
          <span key={label} className="flex items-center gap-2"><Checkbox aria-label={label} {...props} />{label}</span>
        ))}
      </div>
    </Sample>
  );
}

function Menus() {
  const [theme, setTheme] = useState("system");
  return (
    <Sample name="DropdownMenu">
      <DropdownMenu>
        <DropdownMenuTrigger className={cn(buttonVariants({ variant: "outline" }))}>Open menu<ChevronDown aria-hidden /></DropdownMenuTrigger>
        <DropdownMenuContent className="w-64">
          <DropdownMenuItem><Download aria-hidden />Export</DropdownMenuItem>
          <DropdownMenuItem>{LONG}</DropdownMenuItem>
          <DropdownMenuItem disabled>Disabled</DropdownMenuItem>
          <DropdownMenuLinkItem closeOnClick render={<Link href={HERE} />}>A link</DropdownMenuLinkItem>
          <DropdownMenuSeparator />
          <DropdownMenuCheckboxItem defaultChecked>Uses</DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem>Files</DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-label text-muted-foreground">Theme</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
              <DropdownMenuRadioItem value="system">System</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dark">Dark</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </Sample>
  );
}

function TabViews() {
  return (
    <Sample name="Tabs">
      <Tabs defaultValue="components">
        <TabsList>
          <TabsTrigger value="components">Components</TabsTrigger>
          <TabsTrigger value="migrations">Migrations</TabsTrigger>
          <TabsTrigger value="scans" disabled>Disabled</TabsTrigger>
        </TabsList>
        <TabsContent value="components">The components view</TabsContent>
        <TabsContent value="migrations">The migrations view</TabsContent>
      </Tabs>
    </Sample>
  );
}

const TOGGLE_VARIANTS = ["default", "outline"] as const;

function Toggles() {
  return TOGGLE_VARIANTS.map((variant) => (
    <Sample key={variant} name={`Toggle ${variant}`}>
      <Row>
        <Toggle variant={variant}><PanelRight aria-hidden />Off</Toggle>
        <Toggle variant={variant} defaultPressed><PanelRight aria-hidden />On</Toggle>
        <Toggle variant={variant} disabled>Disabled</Toggle>
      </Row>
    </Sample>
  ));
}

function Fields() {
  const [empty, setEmpty] = useState("");
  const [query, setQuery] = useState("Button");
  const [long, setLong] = useState(LONG);
  return (
    <>
      <Sample name="Input">
        <div className="grid max-w-xs gap-2">
          <Input aria-label="Empty" placeholder="Name" />
          <Input aria-label="Filled" defaultValue="Button adoption" />
          <Input aria-label="Long text" defaultValue={LONG} />
          <Input aria-label="Disabled" defaultValue="Disabled" disabled />
          <Input aria-label="Invalid" defaultValue="Invalid" aria-invalid />
        </div>
      </Sample>
      <Sample name="SearchInput">
        <div className="grid max-w-xs gap-2">
          <SearchInput aria-label="Empty search" placeholder="Search components" value={empty} onValueChange={setEmpty} />
          <SearchInput aria-label="Filled search" value={query} onValueChange={setQuery} />
          <SearchInput aria-label="Long search" value={long} onValueChange={setLong} />
          <SearchInput aria-label="Disabled search" placeholder="Disabled" value="" onValueChange={noop} disabled />
        </div>
      </Sample>
    </>
  );
}

type Component = { name: string; uses: number };
type Column = keyof Component;
const COMPONENTS: Component[] = [{ name: "Button", uses: 1204 }, { name: "Card", uses: 310 }, { name: "Tooltip", uses: 9 }, { name: LONG, uses: 2 }];
const NUMERIC: ReadonlySet<Column> = new Set<Column>(["uses"]);

function ListTable() {
  const { sortKey, sortDir, toggleSort } = useSort<Column>("uses", "desc", NUMERIC);
  return (
    <Sample name="Table, with SortButton. Card is selected">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead aria-sort={ariaSort("name", sortKey, sortDir)}><SortButton label="Component" sortKey="name" current={sortKey} dir={sortDir} onClick={toggleSort} /></TableHead>
            <TableHead aria-sort={ariaSort("uses", sortKey, sortDir)}><SortButton label="Uses" sortKey="uses" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" /></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortRows(COMPONENTS, sortKey, sortDir, (row, key) => row[key]).map((row) => (
            <TableRow key={row.name} data-state={row.name === "Card" ? "selected" : undefined}>
              <TableCell className="max-w-48 truncate">{row.name}</TableCell>
              <TableCell className="text-right tabular-nums">{row.uses.toLocaleString("en")}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Sample>
  );
}

function RowTargets() {
  return (
    <>
      <Sample name="CellLink">
        <Table>
          <TableBody>
            <TableRow>
              <CellLink href={HERE}>Button</CellLink>
              <CellLink href={HERE} tabIndex={-1} className="text-right tabular-nums">1,204</CellLink>
            </TableRow>
          </TableBody>
        </Table>
      </Sample>
      <Sample name="TableRowButton">
        <Table>
          <TableBody>
            <TableRow>
              <TableCell><TableRowButton>Button<DeprecatedMark /></TableRowButton></TableCell>
              <TableCell className="text-right tabular-nums">1,204</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </Sample>
    </>
  );
}

function Panels() {
  return (
    <Sample name="The panel class">
      <div className="panel p-4 text-sm">A form or a list</div>
    </Sample>
  );
}

function Dialogs() {
  const [open, setOpen] = useState<"animated" | "instant" | null>(null);
  return (
    <Sample name="Dialog">
      <Row>
        <Button variant="outline" onClick={() => setOpen("animated")}>Open dialog</Button>
        <Button variant="outline" onClick={() => setOpen("instant")}>Open without animation</Button>
      </Row>
      <Dialog open={open !== null} onOpenChange={(next) => !next && setOpen(null)}>
        <DialogContent instant={open === "instant"} className="space-y-4">
          <DialogTitle>Delete this chart?</DialogTitle>
          <DialogDescription>Everyone loses it.</DialogDescription>
          <div className="flex justify-end gap-2">
            <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
            <DialogClose render={<Button variant="destructive" />}><Trash2 aria-hidden />Delete</DialogClose>
          </div>
        </DialogContent>
      </Dialog>
    </Sample>
  );
}

function Drawers() {
  const [open, setOpen] = useState(false);
  return (
    <Sample name="Drawer">
      <Button variant="outline" onClick={() => setOpen(true)}>Open drawer</Button>
      <Drawer open={open} onOpenChange={setOpen} swipeDirection="down">
        <DrawerContent aria-label="Details for Button" className="space-y-2 px-4 pt-3 pb-6 text-sm">
          <p className="font-medium">Button</p>
          <p className="text-muted-foreground">1,204 uses</p>
        </DrawerContent>
      </Drawer>
    </Sample>
  );
}

function Popovers() {
  return (
    <>
      <Sample name="Popover">
        <Popover>
          <PopoverTrigger className={cn(buttonVariants({ variant: "outline" }))}>Open popover</PopoverTrigger>
          <PopoverContent align="start"><PopoverTitle>Filters</PopoverTitle>Deprecated only</PopoverContent>
        </Popover>
      </Sample>
      <Sample name="InfoNote">
        <Row><span className="text-sm">Uses</span><InfoNote label="About uses">Every place a component is rendered.</InfoNote></Row>
      </Sample>
    </>
  );
}

const BADGE_VARIANTS = ["default", "secondary", "outline", "warning"] as const;

function Badges() {
  return (
    <>
      <Sample name={`Badge ${BADGE_VARIANTS.join(", ")}`}>
        <Row>
          {BADGE_VARIANTS.map((variant) => <Badge key={variant} variant={variant}>Added</Badge>)}
          <Badge variant="outline"><Check aria-hidden />With an icon</Badge>
        </Row>
      </Sample>
      <Sample name="DeprecatedBadge, DeprecatedMark">
        <Row><DeprecatedBadge /><DeprecatedMark /></Row>
      </Sample>
    </>
  );
}

const TAGS = (["teal", "violet", "blue", "berry", "orchid"] as const).map((color) => ({ id: color, category: "Team", value: color, color }));

function Tags() {
  return (
    <>
      <Sample name="TagChip">
        <Row>{TAGS.map((tag) => <TagChip key={tag.id} tag={tag} />)}</Row>
      </Sample>
      <Sample name="TagChips">
        <TagChips tags={TAGS} />
      </Sample>
    </>
  );
}

function EmptyStates() {
  return (
    <>
      <Sample name="EmptyState">
        <EmptyState icon={<Inbox className="size-6" />} title="No charts yet." description="Make one from any component." action={<Button variant="outline">New chart</Button>} />
      </Sample>
      <Sample name="EmptyState with FirstScanCta">
        <EmptyState title="No scans yet." action={<FirstScanCta />} />
      </Sample>
      <Sample name="NoMatches">
        <NoMatches clearLabel="Clear search" onClear={noop}>No components match “Buton”.</NoMatches>
      </Sample>
      <Sample name="LoadError">
        <LoadError what="your repos" reset={noop} />
      </Sample>
    </>
  );
}

function Skeletons() {
  return (
    <>
      <Sample name="TableSkeleton">
        <TableSkeleton rows={3} columns={3} />
      </Sample>
      <Sample name="TableSkeleton with a toolbar">
        <TableSkeleton rows={3} toolbar />
      </Sample>
    </>
  );
}

function SwapIcons() {
  const [copied, setCopied] = useState(false);
  return (
    <Sample name="SwapIcon">
      <Button variant="outline" onClick={() => setCopied(!copied)}>
        <SwapIcon shown={copied ? "copied" : "ready"} icons={{ ready: <Copy />, copied: <Check /> }} />
        {copied ? "Copied" : "Copy"}
      </Button>
    </Sample>
  );
}

const SCANS = [
  { day: "3 Nov", button: 320, card: 120, old: 210 },
  { day: "10 Nov", button: 410, card: 160, old: 170 },
  { day: "17 Nov", button: 480, card: 150, old: 90 },
  { day: "24 Nov", button: 560, card: 190, old: 40 },
];
const SERIES = {
  button: { label: "Button", color: "var(--viz-primary)" },
  card: { label: "Card", color: "var(--viz-cat-2)" },
  old: { label: "OldButton", color: "var(--viz-deprecated)" },
};

function Charts() {
  return (
    <Sample name="ChartContainer, ChartTooltip, ChartTooltipContent">
      <ChartContainer config={SERIES} className="h-64 w-full">
        <LineChart data={SCANS}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="day" tick={CHART_TICK_FONT} tickLine={false} axisLine={false} padding={{ left: 24, right: 24 }} />
          <YAxis width={40} tick={CHART_TICK_FONT} tickLine={false} axisLine={false} />
          <ChartTooltip defaultIndex={1} isAnimationActive={false} content={<ChartTooltipContent />} />
          {Object.keys(SERIES).map((key) => <Line key={key} dataKey={key} stroke={`var(--color-${key})`} strokeWidth={2} dot={false} isAnimationActive={false} />)}
        </LineChart>
      </ChartContainer>
    </Sample>
  );
}

function Marks() {
  return (
    <>
      <Sample name="BrandMark">
        <Row><BrandMark /><BrandMark className="size-10" /></Row>
      </Sample>
      <Sample name="SeparatorDot">
        <p className="flex gap-1.5 text-sm"><span>8 repos</span><SeparatorDot /><span>12 scans</span></p>
      </Sample>
    </>
  );
}

/** In the order of the table in DESIGN.md, then the pieces it leaves out. */
const SECTIONS = [
  { title: "Start a page", Samples: PageHeaders },
  { title: "Offer an action", Samples: Buttons },
  { title: "Pick one of a few options", Samples: Switchers },
  { title: "Pick one from a longer list", Samples: Selects },
  { title: "Pick several from a list", Samples: Checkboxes },
  { title: "Offer a menu of actions", Samples: Menus },
  { title: "Move between views of one page", Samples: TabViews },
  { title: "Show or hide part of a page", Samples: Toggles },
  { title: "Take text, or filter a list", Samples: Fields },
  { title: "List data", Samples: ListTable },
  { title: "Make a whole table row a link or a button", Samples: RowTargets },
  { title: "Box a list, form, or table", Samples: Panels },
  { title: "Ask for input or confirmation", Samples: Dialogs },
  { title: "Show details in a sheet", Samples: Drawers },
  { title: "Open filters or details beside a button", Samples: Popovers },
  { title: "Mark a state in a word or two", Samples: Badges },
  { title: "Show a tag", Samples: Tags },
  { title: "Say there's nothing here", Samples: EmptyStates },
  { title: "Hold a table's place while it loads", Samples: Skeletons },
  { title: "Fade one icon into another", Samples: SwapIcons },
  { title: "Draw a chart", Samples: Charts },
  { title: "Other marks", Samples: Marks },
];

const PANE = "panel min-w-0 space-y-4 p-4 text-foreground";

/** Each section in light beside dark. In the dark theme, only dark shows. */
export function ComponentSections() {
  return SECTIONS.map(({ title, Samples }) => (
    <section key={title} className="space-y-2">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="grid gap-4 not-dark:lg:grid-cols-2">
        <div className={`${PANE} dark:hidden`}><Samples /></div>
        <div className={`${PANE} dark`}><Samples /></div>
      </div>
    </section>
  ));
}
