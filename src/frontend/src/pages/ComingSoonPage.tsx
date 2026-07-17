import { Button } from "@/components/ui/button";
import AppLayout from "@/layouts/AppLayout";
import { Link } from "@tanstack/react-router";
import { Construction } from "lucide-react";

interface Props {
  title: string;
  description: string;
}

export default function ComingSoonPage({ title, description }: Props) {
  return (
    <AppLayout>
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <div className="size-16 rounded-2xl bg-muted flex items-center justify-center mb-5">
          <Construction className="size-8 text-muted-foreground" />
        </div>
        <h1 className="text-2xl font-display font-bold text-foreground mb-2">
          {title}
        </h1>
        <p className="text-muted-foreground max-w-md mb-6">{description}</p>
        <Link to="/dashboard">
          <Button variant="outline">Back to Dashboard</Button>
        </Link>
      </div>
    </AppLayout>
  );
}
