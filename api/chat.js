    } catch (error) {
        console.error("SPACE STUDIO AI error:", error);

        return res.status(500).json({
            error: "AI request failed. Check the Vercel function logs."
        });
    }
